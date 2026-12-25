//! The WebAssembly doorway: three functions that pass bytes in and out. The only unsafe
//! code in the engine. The app's side of it is in `app/`.
//!
//! To ask something, the app calls `engine_alloc(n)`, writes `n` bytes of JSON there and
//! calls `engine_answer(ptr, n)`, which takes those bytes back. The answer is
//! `(ptr << 32) | len`; the app reads it, then hands it to `engine_free(ptr, len)`.
#![cfg(target_arch = "wasm32")]
#![allow(unsafe_code)]

use crate::api::Engine;
use std::cell::RefCell;

thread_local! {
    static ENGINE: RefCell<Engine> = RefCell::default();
}

fn give(bytes: Box<[u8]>) -> *mut u8 {
    Box::into_raw(bytes).cast()
}

/// # Safety
/// `ptr` and `len` must come from `give`, and not have been taken already.
unsafe fn take(ptr: *mut u8, len: usize) -> Box<[u8]> {
    // SAFETY: `give` made this pointer from a boxed slice of `len` bytes.
    unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) }
}

#[unsafe(no_mangle)]
extern "C" fn engine_alloc(len: usize) -> *mut u8 {
    give(vec![0; len].into_boxed_slice())
}

/// # Safety
/// `ptr` and `len` must be an answer that hasn't been freed.
#[unsafe(no_mangle)]
unsafe extern "C" fn engine_free(ptr: *mut u8, len: usize) {
    // SAFETY: the caller's promise.
    drop(unsafe { take(ptr, len) });
}

/// # Safety
/// `ptr` must come from `engine_alloc(len)`, and not have been used already.
#[unsafe(no_mangle)]
unsafe extern "C" fn engine_answer(ptr: *mut u8, len: usize) -> u64 {
    // SAFETY: the caller's promise.
    let request = unsafe { take(ptr, len) };
    let answer = ENGINE.with_borrow_mut(|engine| engine.answer(&request)).into_bytes().into_boxed_slice();
    let len = answer.len() as u64;
    ((give(answer) as u64) << 32) | len
}
