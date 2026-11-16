/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use windows_sys::Win32::Foundation::{GetLastError, FALSE, HANDLE};
use windows_sys::Win32::System::IO::OVERLAPPED;

pub(super) unsafe fn get_overlapped_result_ex(
    file: HANDLE,
    overlapped: *const OVERLAPPED,
    transferred: *mut u32,
    milliseconds: u32,
    alertable: windows_sys::core::BOOL,
) -> windows_sys::core::BOOL {
    use windows_sys::Win32::{
        Foundation::{SetLastError, ERROR_IO_INCOMPLETE, WAIT_FAILED, WAIT_OBJECT_0},
        System::{Threading::WaitForSingleObjectEx, IO::GetOverlappedResult},
    };
    let result = unsafe { GetOverlappedResult(file, overlapped, transferred, FALSE) };
    if result != FALSE || unsafe { GetLastError() } != ERROR_IO_INCOMPLETE || milliseconds == 0 {
        return result;
    }
    let event = unsafe { (*overlapped).hEvent };
    let wait = unsafe {
        WaitForSingleObjectEx(
            if event.is_null() { file } else { event },
            milliseconds,
            alertable,
        )
    };
    if wait == WAIT_OBJECT_0 {
        unsafe { GetOverlappedResult(file, overlapped, transferred, FALSE) }
    } else {
        if wait != WAIT_FAILED {
            unsafe { SetLastError(wait) };
        }
        FALSE
    }
}
