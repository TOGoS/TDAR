fn char_is_word_splitter(c: char) -> bool {
    c == ' ' || c == '-' || c == '_' || c == '.' || c == '\t'
}
fn char_is_and(c: char) -> bool {
    c == '+' || c == '&'
}
// everything else
fn char_should_be_ignored(c: char) -> bool {
    !c.is_ascii_alphanumeric() && c != ' '
}

fn split_words(phrase: &str) -> Vec<String> {
    phrase
        .replace(char_is_word_splitter, " ")
        .replace(char_is_and, " and ")
        .replace(char_should_be_ignored, "")
        .split(' ')
        .map(|str| str.to_string())
        .collect()
}

// LIKE_THIS_ABC
pub fn const_case(phrase: &str) -> String {
    let mut first = true;
    let mut result = String::new();
    for word in split_words(phrase) {
        if word.len() > 0 {
            if first {
                first = false;
            } else {
                result.push_str("_");
            }
            result.push_str(&word.to_uppercase());
        }
    }
    result
}

// likeThisAbc
pub fn camel_case(phrase: &str) -> String {
    let mut first = true;
    let mut result = String::new();
    for word in split_words(phrase) {
        if first {
            first = false;
            result.push_str(&word.to_lowercase());
        } else if word.len() > 0 {
            let (firstchar, rest) = word.split_at(1);
            result.push_str(&firstchar.to_uppercase());
            result.push_str(&rest.to_lowercase());
        }
    }
    result
}

// LikeThisABC
pub fn upper_camel_case(phrase: &str) -> String {
    let mut result = String::new();
    for word in split_words(phrase) {
        if word.len() > 0 {
            let (firstchar, rest) = word.split_at(1);
            result.push_str(&firstchar.to_uppercase());
            result.push_str(&rest);
        }
    }
    result
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn test_camelcase_foo_bar() {
        assert_eq!("fooBar", &camel_case("foo bar"));
        assert_eq!("fooBar", &camel_case("foo bar"));
    }

    #[test]
    fn test_camelcase_foo_and_bar() {
        assert_eq!("fooAndBar", &camel_case("foo+bar"));
        assert_eq!("fooAndBar", &camel_case("foo + bar"));
    }

    #[test]
    fn test_camelcase_thing_dot_stuff_node() {
        assert_eq!("thingStuffNode", &camel_case("thing.stuff node"));
    }
}
