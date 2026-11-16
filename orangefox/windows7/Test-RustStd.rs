/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#![windows_subsystem = "windows"]

use std::collections::HashMap;
use std::fs;
use std::sync::{mpsc, Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

fn main() {
    let directory = std::env::current_exe()
        .unwrap()
        .parent()
        .unwrap()
        .to_path_buf();
    let start = Instant::now();
    let (sender, receiver) = mpsc::channel();
    let producer = thread::spawn(move || {
        for number in 0u64..1000 {
            sender.send(number).unwrap();
        }
    });
    let sum: u64 = receiver.iter().sum();
    producer.join().unwrap();

    let shared = Arc::new((Mutex::new(false), Condvar::new()));
    let worker_shared = Arc::clone(&shared);
    let worker = thread::spawn(move || {
        let (mutex, condition) = &*worker_shared;
        let (state, _) = condition
            .wait_timeout_while(mutex.lock().unwrap(), Duration::from_secs(2), |state| {
                !*state
            })
            .unwrap();
        *state
    });
    {
        let (mutex, condition) = &*shared;
        *mutex.lock().unwrap() = true;
        condition.notify_one();
    }
    let condition = worker.join().unwrap();
    let mut map = HashMap::new();
    for value in 0..128 {
        map.insert(value, value * 2);
    }
    let random_seed = map.get(&127) == Some(&254);
    let now = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .is_ok();
    let temporary = directory.join("rust-std-test.tmp");
    let file_io = fs::write(&temporary, b"OrangeFox Win7").is_ok()
        && fs::read(&temporary).ok().as_deref() == Some(b"OrangeFox Win7");
    let _ = fs::remove_file(&temporary);
    let vendor = cfg!(target_vendor = "win7");
    let passed = sum == 499500 && condition && random_seed && now && file_io && vendor;
    let report = format!(
        "{{\"passed\":{passed},\"win7Target\":{vendor},\"channelSum\":{sum},\"conditionVariable\":{condition},\"hashMapSeed\":{random_seed},\"systemTime\":{now},\"fileIo\":{file_io},\"elapsedMs\":{}}}\n",
        start.elapsed().as_millis()
    );
    fs::write(directory.join("win7-rust-std.json"), report).unwrap();
    if !passed {
        std::process::exit(1);
    }
}
