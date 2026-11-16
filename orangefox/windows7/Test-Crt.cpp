/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <atomic>
#include <chrono>
#include <filesystem>
#include <fstream>
#include <mutex>
#include <random>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
  wchar_t executable[MAX_PATH];
  DWORD length = GetModuleFileNameW(nullptr, executable, MAX_PATH);
  if (!length || length >= MAX_PATH) {
    return 2;
  }
  const auto directory = std::filesystem::path(executable).parent_path();
  bool atomicWait = false;
  bool mutexContention = false;
  bool fileIo = false;
  bool exception = false;
  bool random = false;
  bool clock = false;
  try {
    std::atomic<int> value{0};
    std::thread worker([&] {
      while (value.load() == 0) {
        value.wait(0);
      }
      atomicWait = value.load() == 42;
    });
    std::this_thread::sleep_for(std::chrono::milliseconds(30));
    value.store(42);
    value.notify_one();
    worker.join();
    std::mutex mutex;
    unsigned counter = 0;
    std::vector<std::thread> threads;
    for (unsigned i = 0; i < 8; ++i) {
      threads.emplace_back([&] {
        for (unsigned j = 0; j < 10000; ++j) {
          std::lock_guard<std::mutex> lock(mutex);
          ++counter;
        }
      });
    }
    for (auto& thread : threads) {
      thread.join();
    }
    mutexContention = counter == 80000;
    const auto file = directory / "crt-test.tmp";
    {
      std::ofstream output(file);
      output << "win7";
    }
    std::ifstream input(file);
    std::string content;
    input >> content;
    input.close();
    fileIo = content == "win7" && std::filesystem::file_size(file) == 4;
    fileIo = std::filesystem::remove(file) && fileIo;
    std::random_device entropy;
    (void)entropy();
    random = true;
    clock = std::chrono::system_clock::now().time_since_epoch().count() > 0;
    try {
      throw std::runtime_error("Windows 7 unwind test");
    } catch (const std::runtime_error& error) {
      exception = std::string(error.what()) == "Windows 7 unwind test";
    }
  } catch (...) {
  }
  const bool passed =
      atomicWait && mutexContention && fileIo && exception && random && clock;
  std::ofstream report(directory / "win7-crt.json");
  report << std::boolalpha << "{\"passed\":" << passed
         << ",\"atomicWait\":" << atomicWait << ",\"filesystem\":" << fileIo
         << ",\"mutexContention80000\":" << mutexContention
         << ",\"exceptionUnwind\":" << exception
         << ",\"randomDevice\":" << random << ",\"systemClock\":" << clock
         << "}\n";
  return passed && report.good() ? 0 : 1;
}
