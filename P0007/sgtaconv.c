#include <stdio.h>
#include <string.h>

/* Something to provide htonl: */
#ifdef _WIN32
#include <winsock.h>
#else
#include <arpa/inet.h>
#endif

/* For changing the mode on stdout */
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif


/* Au Stuff */

#define AU_MAGIC_NUMBER 0x2e736e64
#define AU_HEADER_ELEMENT_COUNT 6
#define AU_HEADER_LENGTH 24 /* 4 * 6 */
#define AU_F32_FORMAT_ID 6

size_t write_au_header(FILE *dest, unsigned int payload_length, unsigned int format_id, unsigned int sample_rate, unsigned int channel_count) {
  int headerbuf[] = {
    AU_MAGIC_NUMBER, AU_HEADER_LENGTH, payload_length,
    AU_F32_FORMAT_ID, sample_rate, channel_count
  };
  for( unsigned int i=0; i<AU_HEADER_ELEMENT_COUNT; ++i ) {
    headerbuf[i] = htonl(headerbuf[i]);
  }
  return fwrite(headerbuf, AU_HEADER_ELEMENT_COUNT, 4, dest);
}

/* Other Functions */

void htonl_inplace_vec(void *vvec, size_t len) {
  unsigned int *vec = vvec;
  while(len > 0) {
    *vec = htonl(*vec);
    ++vec;
    --len;
  }
}



/* The Converter */

struct TokenBuffer {
  char text[128];
  int length;
} token_buffer;

enum ReadState {
  RS_NONE,
  RS_SAMPLE_RATE,
  RS_CHANNEL_COUNT,
  RS_SAMPLE_DATA,
  RS_LINE_COMMENT,
  RS_EXPECTING_END_OF_COMMAND
} read_state = RS_NONE;

enum WriteState {
  WS_NOT_STARTED,
  WS_HEADER_WRITTEN,
} write_state = WS_NOT_STARTED;

#define SAMPLE_BUFFER_SIZE 128
struct SampleBuffer {
  float data[SAMPLE_BUFFER_SIZE];
  int length;
} sample_buffer;

unsigned int sample_rate;
unsigned int channel_count;
FILE *output_stream;


void flush_samples() {
  if( write_state == WS_NOT_STARTED ) {
    write_au_header(output_stream, 0xFFFFFFFF, AU_F32_FORMAT_ID, sample_rate, channel_count);
    write_state = WS_HEADER_WRITTEN;
  }
#ifdef debug_sample_flush
  fprintf(stderr, "Debug: Flushing %u samples: ", sample_buffer.length);
  for( unsigned int i=0; i<sample_buffer.length; ++i ) {
    fprintf(stderr, " %f", sample_buffer.data[i]);
  }
  fprintf(stderr, "\n");
#endif
  htonl_inplace_vec(sample_buffer.data, sample_buffer.length);
  fwrite(sample_buffer.data, sample_buffer.length, 4, output_stream);
  sample_buffer.length = 0;
}

void sample_added() {
  if( sample_buffer.length == SAMPLE_BUFFER_SIZE ) {
    flush_samples();
  }
}

const char *read_state_name(enum ReadState rs) {
  switch(rs) {
  case RS_NONE: return "none";
  case RS_SAMPLE_RATE: return "sample-rate";
  case RS_CHANNEL_COUNT: return "channel-count";
  case RS_SAMPLE_DATA: return "sample-data";
  case RS_LINE_COMMENT: return "line-comment";
  case RS_EXPECTING_END_OF_COMMAND: return "expecting-end-of-command";
  default: return "?";
  }
}

void on_token_read(char *text) {
  //fprintf(stderr, "Debug: Read token '%s', read_state = '%s'\n", text, read_state_name(read_state));
  switch(read_state) {
  case RS_NONE:
    if( text[0] == '\n' ) {
      // Empty line; ignore
      return;
    }
    if( text[0] == '#' ) {
      read_state = RS_LINE_COMMENT;
      return;
    }
    if( strcmp("sample-rate",text) == 0 ) {
      read_state = RS_SAMPLE_RATE;
      return;
    }
    if( strcmp("channel-count",text) == 0 ) {
      read_state = RS_CHANNEL_COUNT;
      return;
    }
    if( strcmp("sample-data",text) == 0 ) {
      read_state = RS_SAMPLE_DATA;
      return;
    }
    fprintf(stderr, "Warning: Unrecognized command: '%s'\n", text);
    read_state = RS_LINE_COMMENT; // Ignore everything after an unrecognized command!
    return;
  case RS_LINE_COMMENT:
    if( text[0] == '\n' ) {
      read_state = RS_NONE;
    }
    // Ignore everything else
    return;
  case RS_SAMPLE_RATE:
    if( sscanf(text, "%u", &sample_rate) == 0 ) {
      fprintf(stderr, "Warning: Failed to parse sample-rate value: '%s'\n", text);
    } else {
      fprintf(stderr, "Debug: sample-rate %u\n", sample_rate);
    }
    read_state = RS_EXPECTING_END_OF_COMMAND;
    return;
  case RS_CHANNEL_COUNT:
    if( sscanf(text, "%u", &channel_count) == 0 ) {
      fprintf(stderr, "Warning: Failed to parse channel-count value: '%s'\n", text);
    } else {
      fprintf(stderr, "Debug: channel-count %u\n", channel_count);
    }
    read_state = RS_EXPECTING_END_OF_COMMAND;
    return;
  case RS_EXPECTING_END_OF_COMMAND:
    if( text[0] == '#' ) {
      read_state = RS_LINE_COMMENT;
      return;
    }
    if( text[0] == '\n' ) {
      read_state = RS_NONE;
      return;
    }
    fprintf(stderr, "Warning: Unexpected token while expecting end of command: '%s'\n", text);
    return;
  case RS_SAMPLE_DATA:
    if( text[0] == '#' ) {
      flush_samples();
      read_state = RS_LINE_COMMENT;
      return;
    }
    if( text[0] == '\n' ) {
      flush_samples();
      read_state = RS_NONE;
      return;
    }
    if( sscanf(text, "%f", &sample_buffer.data[sample_buffer.length]) ) {
      ++sample_buffer.length;
      sample_added();
    } else {
      fprintf(stderr, "Warning: Failed to parse sample datum: '%s'\n", text);
    }
    return;
  }
  //fprintf(stderr, "Debug: Token read: \"%s\"\n", text);
}

void add_token_char(char c) {
  if( token_buffer.length < sizeof(token_buffer.text) ) {
    token_buffer.text[token_buffer.length] = c;
    ++token_buffer.length;
  }
}

void flush_token() {
  if( token_buffer.length != 0 ) {
    token_buffer.text[token_buffer.length] = 0;
    on_token_read(token_buffer.text);
    token_buffer.length = 0;
  }
}

int is_whitespace(char c) {
  switch(c) {
  case ' ': case '\t': case '\r': case '\n':
    return 1;
  default:
    return 0;
  }
}

void sgta_to_au(FILE *in, FILE *out) {
  int c;

  output_stream = out;

  while( (c = fgetc(in)) != -1 ) {
    //fprintf(stderr, "Debug: Char read: '%c'\n", c);
    if( is_whitespace(c) ) {
      flush_token();
      if( c == '\n' ) {
        on_token_read("\n");
      }
      continue;
    }
    add_token_char(c);
  }
}

int main(int argc, char **argv) {
  token_buffer.length = 0;
  sample_buffer.length = 0;

  // https://stackoverflow.com/questions/23107609/is-there-way-to-set-stdout-to-binary-mode
  // - setmode
  // - open 'CONS'
  
#ifdef _WIN32
  setmode(fileno(stdout), O_BINARY);
#endif

  /*
  const char *output_open_mode = "wb";
  FILE *out = freopen(NULL, output_open_mode, stdout);
  if( out == NULL ) {
    fprintf(stderr, "Error: Failed to reopen stdout in '%s' mode\n", output_open_mode);
    return 1;
  }
  */
  sgta_to_au(stdin, stdout);
  return 0;
}
