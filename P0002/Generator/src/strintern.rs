use crate::util::TRef;

pub fn intern<T: ToString>(string: T) -> TRef<String> {
    // TODO
    TRef::new(string.to_string())
}
