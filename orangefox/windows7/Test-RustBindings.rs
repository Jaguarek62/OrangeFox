/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#![windows_subsystem = "windows"]

use windows_core::{AgileReference, IUnknown, Interface};
use windows_sys::Win32::System::Com::*;

#[path = "../../toolkit/crashreporter/crash_helper_common/src/platform/win7_io.rs"]
mod win7_io;

fn test_io() -> bool {
    use windows_sys::Win32::{
        Foundation::*,
        Storage::FileSystem::*,
        System::{Pipes::*, Threading::*, IO::*},
    };
    unsafe {
        let name: Vec<u16> = format!("\\\\.\\pipe\\orangefox-win7-test-{}\0", std::process::id())
            .encode_utf16()
            .collect();
        let pipe = CreateNamedPipeW(
            name.as_ptr(),
            PIPE_ACCESS_INBOUND | FILE_FLAG_OVERLAPPED,
            PIPE_TYPE_BYTE | PIPE_WAIT,
            1,
            1024,
            1024,
            0,
            core::ptr::null(),
        );
        if pipe == INVALID_HANDLE_VALUE {
            return false;
        }
        let event = CreateEventW(core::ptr::null(), FALSE, FALSE, core::ptr::null());
        if event.is_null() {
            CloseHandle(pipe);
            return false;
        }
        let mut overlapped: OVERLAPPED = core::mem::zeroed();
        overlapped.hEvent = event;
        let mut count = 0;
        let pending =
            ConnectNamedPipe(pipe, &mut overlapped) == FALSE && GetLastError() == ERROR_IO_PENDING;
        let immediate = win7_io::get_overlapped_result_ex(pipe, &overlapped, &mut count, 0, FALSE)
            == FALSE
            && GetLastError() == ERROR_IO_INCOMPLETE;
        let timeout = win7_io::get_overlapped_result_ex(pipe, &overlapped, &mut count, 20, FALSE)
            == FALSE
            && GetLastError() == WAIT_TIMEOUT;
        let client = CreateFileW(
            name.as_ptr(),
            GENERIC_WRITE,
            0,
            core::ptr::null(),
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            core::ptr::null_mut(),
        );
        let connected = client != INVALID_HANDLE_VALUE
            && win7_io::get_overlapped_result_ex(pipe, &overlapped, &mut count, 1000, FALSE)
                != FALSE;
        let mut data = [0u8; 4];
        let mut read: OVERLAPPED = core::mem::zeroed();
        read.hEvent = event;
        ResetEvent(event);
        let read_pending = connected
            && ReadFile(pipe, data.as_mut_ptr(), 4, core::ptr::null_mut(), &mut read) == FALSE
            && GetLastError() == ERROR_IO_PENDING;
        let wrote = connected
            && WriteFile(
                client,
                b"win7".as_ptr(),
                4,
                &mut count,
                core::ptr::null_mut(),
            ) != FALSE;
        let completed = read_pending
            && wrote
            && win7_io::get_overlapped_result_ex(pipe, &read, &mut count, 1000, FALSE) != FALSE
            && count == 4
            && data == *b"win7";
        CancelIoEx(pipe, core::ptr::null());
        if client != INVALID_HANDLE_VALUE {
            CloseHandle(client);
        }
        CloseHandle(pipe);
        CloseHandle(event);
        pending && immediate && timeout && connected && completed
    }
}

fn main() {
    let mut memory = false;
    let mut marshaler = false;
    let mut agile_error = false;
    let mut mta_cookie = core::ptr::null_mut();
    let mta = unsafe { CoIncrementMTAUsage(&mut mta_cookie) };
    let initialized =
        unsafe { CoInitializeEx(core::ptr::null(), COINIT_MULTITHREADED as u32) } >= 0;
    if initialized {
        unsafe {
            let block = CoTaskMemAlloc(128);
            if !block.is_null() {
                (block as *mut u8).write_bytes(0x37, 128);
                memory = true;
                CoTaskMemFree(block);
            }
            let mut pointer = core::ptr::null_mut();
            if CoCreateFreeThreadedMarshaler(core::ptr::null_mut(), &mut pointer) >= 0
                && !pointer.is_null()
            {
                marshaler = true;
                let object = IUnknown::from_raw(pointer);
                agile_error = matches!(AgileReference::new(&object), Err(error) if error.code().0 == 0x80004001u32 as i32);
                drop(object);
            }
            CoUninitialize();
        }
    }
    let mta_unavailable = mta == 0x80004001u32 as i32 && mta_cookie.is_null();
    let io = test_io();
    let passed = io && initialized && memory && marshaler && agile_error && mta_unavailable;
    let directory = std::env::current_exe()
        .unwrap()
        .parent()
        .unwrap()
        .to_path_buf();
    std::fs::write(directory.join("win7-rust-bindings.json"), format!(
        "{{\"passed\":{passed},\"overlappedIo\":{io},\"comInitialized\":{initialized},\"comAllocator\":{memory},\"freeThreadedMarshaler\":{marshaler},\"agileUnsupported\":{agile_error},\"mtaUnsupported\":{mta_unavailable}}}\n"
    )).unwrap();
    if !passed {
        std::process::exit(1);
    }
}
