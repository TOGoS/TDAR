#![allow(dead_code)]

#[macro_use]
extern crate lazy_static;

pub mod codegen;
mod dimension;
mod expressionparse;
mod expressions;
pub mod model;
pub mod names;
mod pitches;
mod quoteutil;
pub mod rdf;
pub mod sexp;
mod strintern;
pub mod util;
mod wordutil;


#[macro_export]
macro_rules! parse_error {
    ($string:expr) => (crate::util::parse::parse_error($string.to_string()));
    ($format:expr, $($y:expr),+) => (crate::util::parse::parse_error(format!($format, $($y),+)));
}
