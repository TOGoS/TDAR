pub mod parse;

// TRef = 'whatever reference type I generally want to use'
// Arc is a safe bet.
// I may want to have multiple threads at some point.
pub type TRef<T> = std::sync::Arc<T>;

pub type GenericResult<T> = Result<T, Box<dyn std::error::Error>>;
