// Quotes in the conventional backslash-escape style.
// Output should be compatible with C, JSON, etc.

pub fn backslash_escape_essentials(string: &str) -> String {
    string.replace('\\', "\\\\").replace('"', "\\\"")
}

pub fn backslash_escape_standard(string: &str) -> String {
    backslash_escape_essentials(string)
        .replace('\t', "\\t")
        .replace('\r', "\\r")
        .replace('\n', "\\n")
}

pub fn quote(string: &str) -> String {
    format!("\"{}\"", backslash_escape_standard(string))
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn test_quote_empty() {
        assert_eq!("\"\"", quote(""));
    }

    #[test]
    fn test_quote_escapy_stuff() {
        assert_eq!("\"\\r\\n\\\"\\t\"", quote("\r\n\"\t"));
    }
}
