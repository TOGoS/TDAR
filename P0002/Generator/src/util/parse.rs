use std::error::Error;
use std::fmt;

#[derive(Debug, Clone)]
pub enum ParseError {
    Generic { text: String },
}
impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ParseError::Generic { text } => write!(f, "{}", text),
        }
    }
}
impl Error for ParseError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        None
    }
}

pub type ParseResult<V> = Result<V, Box<ParseError>>;

pub fn parse_error<V>(text: String) -> ParseResult<V> {
    Result::Err(Box::new(ParseError::Generic { text: text }))
}
