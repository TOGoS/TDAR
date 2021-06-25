;; Can we output binary data to stdout somehow?

(import (chicken io))
(import (chicken foreign))

(define (switch-stdout-to-binary-mode!)
  (foreign-code #<<EOS

#ifdef _WIN32
  setmode(fileno(stdout), 32768); // O_BINARY = 32768
#endif
EOS
  ))

(define (binout-write-output output-port)
  (write-string "123\n456\n" 8 output-port))

(switch-stdout-to-binary-mode!)
(binout-write-output (current-output-port))
