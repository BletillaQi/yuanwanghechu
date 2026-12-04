#include "event.hpp"
#include <algorithm>
#include <cmath>
#include <ostream>

double Cost::response(double price, double limit) const {
    return std::clamp((price - a) / b, 0.0, limit);
}
double Cost::amount(double q, double hours) const {
    return hours * q * (a + 0.5 * b * q);
}

namespace {
struct Resource {
    std::vector<double> power;
    double energy = 0, cost = 0;
};
struct Limits {
    double shiftEnergy = 0, dischargeEnergy = 0, reboundRoom = 0, chargeRoom = 0;
};
Limits limits(const Event& e) {
    Limits l;
    double endEnergy = 0;
    for (const Slot& s : e.slots) {
        if (s.phase == "event") endEnergy = s.baselineEnergy;
        if (s.phase != "recovery") continue;
        l.reboundRoom += s.reboundLimit * e.dt;
        l.chargeRoom += (e.battery.chargeLimit + s.batteryKw) * e.dt;
    }
    l.shiftEnergy = e.rebound > 0 ? l.reboundRoom / e.rebound : INFINITY;
    l.dischargeEnergy = std::min((endEnergy - e.battery.reserve) * e.battery.etaD,
                                  l.chargeRoom * e.battery.etaC * e.battery.etaD);
    return l;
}

// A shared energy budget subtracts one shadow price from all event intervals.
Resource dispatch(const Event& e, double price, double budget, bool storage) {
    auto power = [&](const Slot& s, double marginal) {
        if (s.phase != "event") return 0.0;
        return storage ? s.storageCost.response(marginal, e.battery.dischargeLimit - s.batteryKw)
                       : s.loadCost.response(marginal, s.loadLimit);
    };
    auto energy = [&](double marginal) {
        double sum = 0;
        for (const Slot& s : e.slots) sum += power(s, marginal) * e.dt;
        return sum;
    };
    double marginal = price;
    if (energy(price) > budget) {
        double lo = 0, hi = price;
        for (int i = 0; i < 90; ++i) {
            double mid = (lo + hi) / 2;
            if (energy(mid) <= budget) lo = mid; else hi = mid;
        }
        marginal = lo;
    }
    Resource r;
    for (const Slot& s : e.slots) {
        double q = power(s, marginal);
        r.power.push_back(q);
        r.energy += q * e.dt;
        r.cost += (storage ? s.storageCost : s.loadCost).amount(q, e.dt);
    }
    return r;
}

struct Outcome {
    double share, internalRate;
    Resource load, storage;
    double delivered, mean, gross, shortfall, penalty, loadNet, storageNet, aggregatorNet;
};
Outcome evaluate(const Event& e, const Limits& l, double energyRate, double share) {
    Outcome o{};
    o.share = share;
    o.internalRate = energyRate * share;
    o.load = dispatch(e, o.internalRate, l.shiftEnergy, false);
    o.storage = dispatch(e, o.internalRate, l.dischargeEnergy, true);
    o.delivered = o.load.energy + o.storage.energy;
    o.mean = o.delivered / e.hours;
    o.gross = energyRate * o.delivered;
    o.shortfall = std::max(0.0, e.target - o.mean);
    o.penalty = o.shortfall * e.penalty;
    o.loadNet = o.internalRate * o.load.energy - o.load.cost;
    o.storageNet = o.internalRate * o.storage.energy - o.storage.cost;
    o.aggregatorNet = o.gross - o.internalRate * o.delivered - o.penalty;
    return o;
}

void totals(std::ostream& out, const Outcome& o) {
    out << "\"share\":" << o.share << ",\"internalRateYuanPerKwh\":" << o.internalRate
        << ",\"deliveredKwh\":" << o.delivered << ",\"qualifiedMeanKw\":" << o.mean
        << ",\"grossCompensationYuan\":" << o.gross << ",\"shortfallKw\":" << o.shortfall
        << ",\"penaltyYuan\":" << o.penalty << ",\"gridNetExpenseYuan\":" << o.gross - o.penalty
        << ",\"loadKwh\":" << o.load.energy << ",\"storageKwh\":" << o.storage.energy
        << ",\"loadPaymentYuan\":" << o.internalRate * o.load.energy
        << ",\"storagePaymentYuan\":" << o.internalRate * o.storage.energy
        << ",\"loadCostYuan\":" << o.load.cost << ",\"storageCostYuan\":" << o.storage.cost
        << ",\"loadNetYuan\":" << o.loadNet << ",\"storageNetYuan\":" << o.storageNet
        << ",\"aggregatorNetYuan\":" << o.aggregatorNet;
}

void trajectory(std::ostream& out, const Event& e, const Limits& l, const Outcome& o) {
    const Battery& b = e.battery;
    double energy = b.initial;
    double recoverLoad = l.reboundRoom > 0 ? o.load.energy * e.rebound / l.reboundRoom : 0;
    double recoverBattery = l.chargeRoom > 0 ? o.storage.energy / (b.etaC * b.etaD * l.chargeRoom) : 0;
    for (size_t i = 0; i < e.slots.size(); ++i) {
        const Slot& s = e.slots[i];
        bool recovery = s.phase == "recovery";
        double rebound = recovery ? s.reboundLimit * recoverLoad : 0;
        double charge = recovery ? (b.chargeLimit + s.batteryKw) * recoverBattery : 0;
        double shift = o.load.power[i], discharge = o.storage.power[i];
        double batteryKw = s.batteryKw + discharge - charge;
        energy -= e.dt * (batteryKw >= 0 ? batteryKw / b.etaD : batteryKw * b.etaC);
        if (i) out << ',';
        out << "{\"index\":" << i << ",\"phase\":\"" << s.phase << "\",\"baselineNetKw\":" << s.net
            << ",\"actualNetKw\":" << s.net - shift - discharge + rebound + charge
            << ",\"qualifiedKw\":" << shift + discharge << ",\"loadReductionKw\":" << shift
            << ",\"reboundKw\":" << rebound << ",\"baselineBatteryKw\":" << s.batteryKw
            << ",\"incrementalDischargeKw\":" << discharge << ",\"recoveryChargeKw\":" << charge
            << ",\"batteryKw\":" << batteryKw << ",\"endEnergyKwh\":" << energy << '}';
    }
}
}

void writePolicy(std::ostream& out, const Event& e, double price, bool perKwh) {
    Limits l = limits(e);
    std::vector<Outcome> candidates;
    size_t best = 0;
    for (double share : e.shares) {
        candidates.push_back(evaluate(e, l, perKwh ? price : price/e.hours, share));
        if (candidates.back().aggregatorNet > candidates[best].aggregatorNet + 1e-9)
            best = candidates.size()-1;
    }
    const Outcome& chosen = candidates[best];
    bool conflict = false;
    out << "{\"rate\":" << price << ',';
    totals(out, chosen);
    out << ",\"candidates\":[";
    for (size_t i = 0; i < candidates.size(); ++i) {
        const Outcome& other = candidates[i];
        if (i) out << ',';
        out << '{'; totals(out, other); out << '}';
        if (other.aggregatorNet < chosen.aggregatorNet - 1e-9 &&
            (other.loadNet > chosen.loadNet + 1e-9 || other.storageNet > chosen.storageNet + 1e-9))
            conflict = true;
    }
    out << "],\"distributionConflict\":" << (conflict ? "true" : "false") << ",\"intervals\":[";
    trajectory(out, e, l, chosen);
    out << "]}";
}
