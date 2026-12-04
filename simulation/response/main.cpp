#include "event.hpp"
#include <fstream>
#include <iomanip>
#include <iostream>
#include <stdexcept>

int main(int argc, char** argv) {
    try {
        if (argc < 4 || argc > 7)
            throw std::invalid_argument("usage: topic2-response FILE|- kw-event|kwh RATE [up to 4 rates]");
        const std::string unit = argv[2];
        if (unit != "kwh" && unit != "kw-event") throw std::invalid_argument("invalid settlement unit");
        std::vector<double> rates;
        for (int i=3; i<argc; ++i) rates.push_back(number(argv[i], 0, 1e6));
        std::ifstream file;
        if (std::string(argv[1]) != "-") {
            file.open(argv[1]);
            if (!file) throw std::invalid_argument("cannot open event CSV");
        }
        Event e = readEvent(file.is_open() ? file : std::cin);
        std::cout << std::setprecision(15) << "{\"modelVersion\":\"vpp-response-v1\",\"unit\":\"" << unit
                  << "\",\"stepMinutes\":" << e.dt*60 << ",\"eventHours\":" << e.hours
                  << ",\"targetMeanKw\":" << e.target << ",\"policies\":[";
        for (size_t i = 0; i < rates.size(); ++i) {
            if (i) std::cout << ',';
            writePolicy(std::cout, e, rates[i], unit == "kwh");
        }
        std::cout << "]}\n";
        return 0;
    } catch (const std::exception& err) {
        std::cerr << err.what() << '\n';
        return 2;
    }
}
