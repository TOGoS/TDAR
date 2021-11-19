#ifndef SG2100_UTIL_EXCHANGE_HPP
#define SG2100_UTIL_EXCHANGE_HPP

namespace sg2100 { namespace util {
	template<class T, class U = T>
	T exchange(T& obj, U&& new_value) {
		T old_value = std::move(obj);
		obj = std::forward<U>(new_value);
		return old_value;
	}
}}

#endif
