#ifndef SG2100_SGTATOOL_SOURCELOCATION_H
#define SG2100_SGTATOOL_SOURCELOCATION_H

#include <ostream>
#include <string_view>

#include <sg2100/sgtatool/ssprintf.hpp>

namespace sg2100 {
	namespace sgtatool {
		template <typename String>
		class SourceLocation {
		public:
			const String filename;
			// For text from files, recommend using line=1, column=1 for first char.
			// Use -1 to mean undefined.
			ptrdiff_t lineNumber;
			ptrdiff_t columnNumber;

			SourceLocation() : filename(""), lineNumber(-1), columnNumber(-1) {}
			SourceLocation(const SourceLocation &sl) : filename(sl.filename), lineNumber(sl.lineNumber), columnNumber(sl.columnNumber) {}
			SourceLocation(SourceLocation &&sl) : filename(std::move(sl.filename)), lineNumber(sl.lineNumber), columnNumber(sl.columnNumber) {}
			SourceLocation(const String &filename, ptrdiff_t lineNumber, ptrdiff_t columnNumber) : filename(filename), lineNumber(lineNumber), columnNumber(columnNumber) {}

			operator std::string() const {
				std::string res = std::string(filename);
				if( this->lineNumber >= 0 || this->columnNumber >= 0 ) {
					res += ssprintf(":%d", this->lineNumber);
				}
				if( this->columnNumber >= 0 ) {
					res += ssprintf(",%d", this->columnNumber);
				}
				return res;
			}

			template <typename Offset>
			SourceLocation charDelta(Offset delta) const {
				return SourceLocation(this->filename, this->lineNumber, this->columnNumber + (int)delta);
			}
		};
	}
}

template<typename String>
std::ostream &operator<<(std::ostream &stream, const sg2100::sgtatool::SourceLocation<String> &sourceLoc) {
	stream << sourceLoc.filename;
	if( sourceLoc.lineNumber >= 0 || sourceLoc.columnNumber >= 0 ) {
		stream << ":" << sourceLoc.lineNumber;
	}
	if( sourceLoc.columnNumber >= 0 ) {
		stream << "," << sourceLoc.columnNumber;
	}
	return stream;
}

#endif
