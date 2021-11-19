#ifdef _WIN32
extern "C" {
	#include <io.h>
	#include <fcntl.h>
	#include <winsock.h>
}
#else
extern "C" {
	#include <arpa/inet.h>
}
#endif

namespace sg2100 { namespace util {
	using ::htonl;
	using ::ntohl;
	using ::htons;
	using ::ntohs;
}}
