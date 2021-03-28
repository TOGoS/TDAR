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
