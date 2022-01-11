#include <windows.h>

// Thanks to https://stackoverflow.com/posts/3136854/revisions

int main(int argc, char **argv)
{
	while (*++argv) {
		HANDLE h;
		DWORD attrs;
		
		attrs = GetFileAttributes(*argv);
		SetFileAttributes(*argv, attrs & ~FILE_ATTRIBUTE_READONLY);
		h = CreateFile(*argv, GENERIC_READ|GENERIC_WRITE, 7, NULL, OPEN_EXISTING, FILE_FLAG_DELETE_ON_CLOSE, NULL);
		SetFileAttributes(*argv, attrs);
		if (h != INVALID_HANDLE_VALUE) {
			CloseHandle(h);
		}
	}
}
