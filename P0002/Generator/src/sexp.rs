use crate::strintern::intern as strintern;
use crate::util::TRef;
use std::error::Error;
use std::fmt;

#[derive(Debug, Eq, PartialEq)]
pub enum SExpression {
    Symbol {
        text: TRef<String>,
    },
    String {
        text: TRef<String>,
    },
    Nil,
    Tree {
        left: TRef<SExpression>,
        right: TRef<SExpression>,
    },
}

impl fmt::Display for SExpression {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> Result<(), std::fmt::Error> {
        use SExpression::*;

        match self {
            Symbol { text } => formatter.write_str(text),
            Nil => formatter.write_str("()"),
            String { text } => formatter.write_str(&crate::quoteutil::quote(text)),
            Tree { left, right } => {
                formatter.write_str("(")?;
                write!(formatter, "{}", left)?;
                let mut the_right: &SExpression = &right;
                loop {
                    match the_right {
                        Nil => {
                            // End of list!
                            break;
                        }
                        Tree { left, right } => {
                            write!(formatter, " {}", left)?;
                            the_right = &**right;
                        }
                        awkward_rightside => {
                            write!(formatter, " . {}", awkward_rightside)?;
                            break;
                        }
                    }
                }
                formatter.write_str(")")
            }
        }
    }
}

lazy_static! {
    static ref THE_NIL: TRef<SExpression> = TRef::new(SExpression::Nil);
}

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

type ParseResult<V> = Result<V, Box<ParseError>>;

fn parse_error<V>(text: String) -> ParseResult<V> {
    Result::Err(Box::new(ParseError::Generic { text: text }))
}

macro_rules! parse_error {
    ($string:expr) => (parse_error($string.to_string()));
    ($format:expr, $($y:expr),+) => (parse_error(format!($format, $($y),+)));
}

fn mktree(left: TRef<SExpression>, right: TRef<SExpression>) -> TRef<SExpression> {
    TRef::new(SExpression::Tree {
        left: left,
        right: right,
    })
}

fn mkstring(text: &str) -> TRef<SExpression> {
    TRef::new(SExpression::String {
        text: strintern(text),
    })
}

fn mksymbol(text: &str) -> TRef<SExpression> {
    TRef::new(SExpression::Symbol {
        text: strintern(text),
    })
}

fn list_to_tree(
    mut list: Vec<TRef<SExpression>>,
    terminal: TRef<SExpression>,
) -> TRef<SExpression> {
    let mut res = terminal;
    while let Some(item) = list.pop() {
        res = TRef::new(SExpression::Tree {
            left: item,
            right: res,
        })
    }
    res
}

fn is_whitespace(c: char) -> bool {
    match c {
        ' ' | '\t' | '\r' | '\n' => true,
        _ => false,
    }
}

struct SExpressionParser<It: Iterator<Item = char>> {
    source_text: It,
    unshift_stack: Vec<char>,
}
impl<It: Iterator<Item = char>> SExpressionParser<It> {
    fn shift_char(&mut self) -> Option<char> {
        self.unshift_stack.pop().or_else(|| self.source_text.next())
    }
    fn unshift_char(&mut self, c: char) {
        self.unshift_stack.push(c);
    }
    fn skip_line(&mut self) -> ParseResult<()> {
        parse_error!("skip_line unimplemented")
    }
    fn skip_whitespace_and_comments(&mut self) -> ParseResult<()> {
        loop {
            match self.shift_char() {
                None => {
                    return parse_error!(
                        "End of stream encountered while attempting to read s-expression"
                    );
                }
                Some(c) => match c {
                    c if is_whitespace(c) => continue,
                    '#' => self.skip_line()?,
                    _ => {
                        self.unshift_char(c);
                        return Ok(());
                    }
                },
            };
        }
    }
    // Call after '(' has been read.
    fn read_parens_rest(&mut self) -> ParseResult<TRef<SExpression>> {
        let mut list: Vec<TRef<SExpression>> = Vec::new();
        let mut terminal = None;
        loop {
            self.skip_whitespace_and_comments()?;
            match self.shift_char() {
                None => {
                    return parse_error!(
                        "End of stream encountered while attempting to read s-expression"
                    );
                }
                Some(c) => match c {
                    ')' => {
                        return Ok(list_to_tree(
                            list,
                            terminal.unwrap_or_else(|| THE_NIL.clone()),
                        ))
                    }
                    _ if terminal.is_some() => {
                        return parse_error!("Read more than one expression after '.'");
                    }
                    _ => {
                        self.unshift_char(c);
                        let next = self.read_sexp()?;
                        match &*next {
                            SExpression::Symbol { text } if **text == "." => {
                                terminal = Some(self.read_sexp()?);
                            }
                            _ => list.push(next),
                        }
                    }
                },
            }
        }
    }
    /// Read the rest (after the initial '\') of a backslash escape sequence
    fn read_escape_sequence_rest(&mut self) -> ParseResult<String> {
        parse_error!("Backslash escape sequences not yet supported")
    }
    fn read_bareword(&mut self) -> ParseResult<String> {
        let mut string: String = String::new();
        loop {
            if let Some(c) = self.shift_char() {
                // Don't need to bother pushing whitespace back?
                if is_whitespace(c) {
                    return Ok(string);
                }
                match c {
                    // Any allowed delimiters
                    ')' => {
                        self.unshift_char(c);
                        return Ok(string);
                    }
                    '\\' => string.push_str(&self.read_escape_sequence_rest()?),
                    '(' | '"' | '\'' => {
                        return parse_error!(
                            "Unexpected special character '{}' in middle of bareword",
                            c
                        );
                    }
                    c => string.push(c),
                }
            } else {
                return Ok(string);
            }
        }
    }
    fn read_quoted_string_rest(&mut self) -> ParseResult<String> {
        let mut string: String = String::new();
        loop {
            if let Some(c) = self.shift_char() {
                match c {
                    '\\' => string.push_str(&self.read_escape_sequence_rest()?),
                    '"' => return Ok(string),
                    c => string.push(c),
                }
            } else {
                return parse_error!("End of stream encountered while reading literal string");
            }
        }
    }
    fn read_sexp(&mut self) -> ParseResult<TRef<SExpression>> {
        loop {
            self.skip_whitespace_and_comments()?;
            match self.shift_char() {
                None => {
                    return parse_error!(
                        "End of stream encountered while attempting to read s-expression"
                    );
                }
                Some(cha) => match cha {
                    '(' => return self.read_parens_rest(),
                    '"' => {
                        return Ok(TRef::new(SExpression::String {
                            text: strintern(self.read_quoted_string_rest()?),
                        }))
                    }
                    _ => {
                        self.unshift_char(cha);
                        return Ok(TRef::new(SExpression::Symbol {
                            text: strintern(self.read_bareword()?),
                        }));
                    }
                },
            };
        }
    }

    fn new(source_text: It) -> Self {
        Self {
            source_text: source_text,
            unshift_stack: Vec::new(),
        }
    }
}

pub fn parse_sexp_from_string(text: &str) -> ParseResult<TRef<SExpression>> {
    SExpressionParser::new(text.chars()).read_sexp()
}

#[cfg(test)]
mod test {
    use super::parse_sexp_from_string as parse;
    use super::*;

    // Literal strings

    #[test]
    fn test_parse_abc_string() {
        assert_eq!(
            SExpression::String {
                text: strintern("abc")
            },
            *parse("\"abc\"").unwrap()
        );
    }

    // Symbols

    #[test]
    fn test_parse_dot_symbol() {
        assert_eq!(
            SExpression::Symbol {
                text: strintern(".")
            },
            *parse(".").unwrap()
        );
    }

    #[test]
    fn test_parse_uri_symbol() {
        assert_eq!(
            SExpression::Symbol {
                text: strintern("http://ns.nuke24.net/SynthGen2100/")
            },
            *parse("http://ns.nuke24.net/SynthGen2100/").unwrap()
        );
    }

    #[test]
    fn test_parse_symbols_and_whitespace() {
        assert_eq!(
            mktree(mksymbol("foo"), mktree(mksymbol("bar"), THE_NIL.clone())),
            parse("(\n  foo\n  bar\n)").unwrap()
        );
    }

    #[test]
    fn test_parse_symbols_and_whitespace_again() {
        assert_eq!(
            mktree(
                mksymbol("foo"),
                mktree(
                    mktree(mksymbol("bar"), THE_NIL.clone()),
                    mktree(mksymbol("baz"), THE_NIL.clone())
                )
            ),
            parse("(\n  foo\n  (bar)\n  baz\n)").unwrap()
        );
    }

    #[test]
    fn test_parse_symbols_and_whitespace_yetagain() {
        assert_eq!(
            mktree(
                mksymbol("foo"),
                mktree(mktree(mksymbol("bar"), THE_NIL.clone()), THE_NIL.clone())
            ),
            parse("(\n  foo\n  (bar)\n)").unwrap()
        );
    }

    #[test]
    fn test_parse_symbols_and_whitespace_yetagain2() {
        assert_eq!(
            mktree(mksymbol("foo"), THE_NIL.clone()),
            parse("(foo  )").unwrap()
        );
    }

    // Basic list syntax

    #[test]
    fn test_parse_nil() {
        assert_eq!(*THE_NIL, parse("()").unwrap());
    }

    #[test]
    fn test_parse_nil_nil() {
        assert_eq!(
            mktree(THE_NIL.clone(), THE_NIL.clone()),
            parse("(())").unwrap()
        );
    }

    #[test]
    fn test_parse_nil_nil_nil() {
        assert_eq!(
            mktree(THE_NIL.clone(), mktree(THE_NIL.clone(), THE_NIL.clone())),
            parse("(() ())").unwrap()
        );
    }

    // Using (..... . whatever) syntax

    #[test]
    fn test_parse_dot_nil() {
        assert_eq!(*THE_NIL, parse("(. ())").unwrap());
    }

    #[test]
    fn test_parse_nil_dot_nil() {
        assert_eq!(
            mktree(THE_NIL.clone(), THE_NIL.clone()),
            parse("(() . ())").unwrap()
        );
    }

    // Stringification

    #[test]
    fn test_format_string() {
        assert_eq!("\"foo bar baz\"", format!("{}", mkstring("foo bar baz")));
    }

    #[test]
    fn test_format_string_with_escapes() {
        assert_eq!(
            "\"foo \\\"bar\\\" baz\\r\\n\"",
            format!("{}", mkstring("foo \"bar\" baz\r\n"))
        );
    }

    #[test]
    fn test_format_symbol() {
        assert_eq!("xyz:123", format!("{}", mksymbol("xyz:123")));
    }

    #[test]
    fn test_format_weird_tree() {
        assert_eq!(
            "(abc . 123)",
            format!("{}", mktree(mksymbol("abc"), mksymbol("123")))
        );
    }

    #[test]
    fn test_format_normal_tree() {
        assert_eq!(
            "(abc 123 def 456)",
            format!(
                "{}",
                mktree(
                    mksymbol("abc"),
                    mktree(
                        mksymbol("123"),
                        mktree(mksymbol("def"), mktree(mksymbol("456"), THE_NIL.clone()))
                    )
                )
            )
        );
    }
}
