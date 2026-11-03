/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! DPI management utilities.

use libloading::os::windows::Library;
use once_cell::sync::Lazy;
use windows_sys::{
    core::w,
    Win32::{
        Foundation::HWND,
        Graphics::Gdi::{
            GetDC, GetDeviceCaps, MonitorFromWindow, ReleaseDC, HMONITOR, LOGPIXELSX,
            MONITOR_DEFAULTTONEAREST,
        },
        System::LibraryLoader::{GetModuleHandleW, GetProcAddress, LOAD_LIBRARY_SEARCH_SYSTEM32},
        UI::{
            HiDpi::{MDT_EFFECTIVE_DPI, MONITOR_DPI_TYPE},
            WindowsAndMessaging::USER_DEFAULT_SCREEN_DPI as DEFAULT_DPI,
        },
    },
};

type GetDpiForWindowFn = unsafe extern "system" fn(HWND) -> u32;
type GetDpiForMonitorFn =
    unsafe extern "system" fn(HMONITOR, MONITOR_DPI_TYPE, *mut u32, *mut u32) -> i32;

static GET_DPI_FOR_WINDOW: Lazy<Option<GetDpiForWindowFn>> = Lazy::new(|| unsafe {
    let module = GetModuleHandleW(w!("user32.dll"));
    if module.is_null() {
        return None;
    }
    GetProcAddress(module, c"GetDpiForWindow".as_ptr().cast())
        .map(|proc| std::mem::transmute::<unsafe extern "system" fn() -> isize, GetDpiForWindowFn>(proc))
});

static SHCORE: Lazy<Option<Library>> = Lazy::new(|| unsafe {
    Library::load_with_flags("shcore.dll", LOAD_LIBRARY_SEARCH_SYSTEM32).ok()
});

static GET_DPI_FOR_MONITOR: Lazy<Option<GetDpiForMonitorFn>> = Lazy::new(|| {
    SHCORE.as_ref().and_then(|library| unsafe {
        library
            .get::<GetDpiForMonitorFn>(b"GetDpiForMonitor\0")
            .ok()
            .map(|symbol| *symbol)
    })
});

// To simplify layout code (avoiding passing values through many functions), we provide an API
// which can set a contextual Dpi.
thread_local! {
    static CONTEXT_DPI: std::cell::Cell<Dpi> = Dpi::default().into();
}

/// A DPI value.
#[derive(Clone, Copy, Debug)]
pub struct Dpi(u32);

impl Default for Dpi {
    fn default() -> Self {
        Dpi(DEFAULT_DPI)
    }
}

impl Dpi {
    /// Create a new Dpi.
    pub fn new(dpi: u32) -> Self {
        Dpi(dpi)
    }

    /// Get the Dpi for the given window.
    pub fn for_window(hwnd: HWND) -> Self {
        if let Some(get_dpi) = *GET_DPI_FOR_WINDOW {
            let dpi = unsafe { get_dpi(hwnd) };
            if dpi > 0 {
                return Dpi(dpi);
            }
        }

        if let Some(get_dpi) = *GET_DPI_FOR_MONITOR {
            let monitor = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
            let (mut x, mut y) = (0, 0);
            if !monitor.is_null()
                && unsafe { get_dpi(monitor, MDT_EFFECTIVE_DPI, &mut x, &mut y) } >= 0
                && x > 0
            {
                return Dpi(x);
            }
        }

        let dc = unsafe { GetDC(hwnd) };
        if !dc.is_null() {
            let dpi = unsafe { GetDeviceCaps(dc, LOGPIXELSX as i32) };
            unsafe { ReleaseDC(hwnd, dc) };
            if dpi > 0 {
                return Dpi(dpi as u32);
            }
        }
        Dpi::default()
    }

    /// Scale a pixel value according to this Dpi.
    pub fn scale(&self, value: u32) -> u32 {
        if self.0 == DEFAULT_DPI {
            value
        } else {
            (value as u64 * self.0 as u64 / DEFAULT_DPI as u64) as u32
        }
    }

    /// Call the given capture with this Dpi set as the contextual Dpi.
    pub fn with_context<F, R>(&self, f: F) -> R
    where
        F: FnOnce() -> R,
    {
        let old = CONTEXT_DPI.replace(*self);
        let ret = f();
        CONTEXT_DPI.set(old);
        ret
    }

    /// Scale a pixel value according to the contextual Dpi.
    pub fn context_scale(value: u32) -> u32 {
        CONTEXT_DPI.get().scale(value)
    }
}
