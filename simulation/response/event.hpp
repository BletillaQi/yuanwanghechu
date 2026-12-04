#pragma once
#include <iosfwd>
#include <string>
#include <vector>

struct Cost {
    double a, b; // Incremental net cost per hour: a*q + b*q*q/2.
    double response(double price, double limit) const;
    double amount(double q, double hours) const;
};
struct Slot {
    std::string phase;
    double net, batteryKw, loadLimit, reboundLimit;
    Cost loadCost, storageCost;
    double baselineEnergy = 0;
};
struct Battery {
    double capacity, initial, reserve, chargeLimit, dischargeLimit, etaC, etaD;
};
struct Event {
    double dt, rebound, target, penalty;
    Battery battery;
    std::vector<double> shares;
    std::vector<Slot> slots;
    double hours = 0;
};
double number(const std::string& s, double minimum, double maximum);
Event readEvent(std::istream& input);
void writePolicy(std::ostream& out, const Event& event, double price, bool perKwh);
