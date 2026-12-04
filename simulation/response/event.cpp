#include "event.hpp"
#include <algorithm>
#include <cmath>
#include <istream>
#include <sstream>
#include <stdexcept>

namespace {
using Fields = std::vector<std::string>;
constexpr double limit = 1e9;
void require(bool ok, const char* message) {
    if (!ok) throw std::invalid_argument(message);
}
Fields split(const std::string& row) {
    Fields result;
    std::istringstream input(row);
    std::string field;
    while (std::getline(input, field, ',')) {
        auto start = field.find_first_not_of(" \t\r");
        auto end = field.find_last_not_of(" \t\r");
        result.push_back(start == std::string::npos ? "" : field.substr(start, end-start+1));
    }
    if (!row.empty() && row.back() == ',') result.emplace_back();
    return result;
}
}

double number(const std::string& s, double minimum, double maximum) {
    size_t used = 0;
    double n = std::stod(s, &used);
    require(used == s.size() && std::isfinite(n) && n >= minimum && n <= maximum, "invalid numeric value");
    return n;
}
Event readEvent(std::istream& input) {
    Event e{};
    std::string row;
    int line = 0, lastPhase = 0;
    double stored = 0;
    try {
        while (std::getline(input, row)) {
            ++line;
            if (line == 1 && row.compare(0,3,"\xef\xbb\xbf") == 0) row.erase(0,3);
            const Fields f = split(row);
            if (line == 1) {
                require(f == Fields{"vpp-response-v1"}, "expected vpp-response-v1");
            } else if (line == 2) {
                require(f.size() == 5 && f[0] == "contract", "invalid contract row");
                e.dt = number(f[1], 1, 1440) / 60;
                e.rebound = number(f[2], 0, 1);
                e.target = number(f[3], 0, limit);
                e.penalty = number(f[4], 0, limit);
            } else if (line == 3) {
                require(f.size() == 8 && f[0] == "battery", "invalid battery row");
                double capacity = number(f[1], 0, limit);
                double initial = number(f[2], 0, capacity);
                e.battery = {capacity, initial, number(f[3], 0, initial), number(f[4], 0, limit),
                             number(f[5], 0, limit), number(f[6], 1e-6, 1), number(f[7], 1e-6, 1)};
                stored = initial;
            } else if (line == 4) {
                require(f.size() >= 2 && f.size() <= 33 && f[0] == "shares", "supply 1 to 32 contract shares");
                for (size_t i = 1; i < f.size(); ++i) e.shares.push_back(number(f[i], 0, 1));
                std::sort(e.shares.begin(), e.shares.end());
                require(std::adjacent_find(e.shares.begin(), e.shares.end()) == e.shares.end(), "duplicate share");
            } else if (line == 5) {
                require(f == Fields{"phase","baselineNetKw","baselineBatteryKw","loadLimitKw","reboundLimitKw",
                                    "loadA","loadB","storageA","storageB"}, "unexpected interval columns");
            } else {
                require(f.size() == 9 && e.slots.size() < 672, "invalid interval or more than 672 intervals");
                int phase = f[0]=="before" ? 0 : f[0]=="event" ? 1 : f[0]=="recovery" ? 2 : -1;
                require(phase >= 0 && phase >= lastPhase, "expected before, event, recovery in chronological order");
                lastPhase = phase;
                const Battery& b = e.battery;
                Slot s{f[0], number(f[1], -limit, limit), number(f[2], -b.chargeLimit, b.dischargeLimit),
                       number(f[3], 0, limit), number(f[4], 0, limit),
                       {number(f[5],0,limit), number(f[6],1e-9,limit)},
                       {number(f[7],0,limit), number(f[8],1e-9,limit)}};
                require(phase != 1 || s.batteryKw >= 0, "event baseline battery must be idle or discharging");
                require(phase != 2 || s.batteryKw <= 0, "recovery baseline battery must be idle or charging");
                stored -= e.dt * (s.batteryKw >= 0 ? s.batteryKw / b.etaD : s.batteryKw * b.etaC);
                require(stored >= b.reserve-1e-8 && stored <= b.capacity+1e-8, "baseline battery energy violates bounds");
                s.baselineEnergy = std::clamp(stored,b.reserve,b.capacity);
                if (phase == 1) e.hours += e.dt;
                e.slots.push_back(s);
            }
        }
        require(e.hours > 0, "at least one event interval required");
    } catch (const std::exception& err) {
        throw std::invalid_argument("event file line " + std::to_string(line) + ": " + err.what());
    }
    return e;
}
