(import (chicken io))
;(import srfi-4)
;(import byte-blob)
;(import endian-blob)

(define (write-thing port t) (display t port))

(define (write-sample-token port sample)
  (write-thing port " ")
  (write-thing port sample))

(define (write-sample-tokens port samples)
  (if (pair? samples) (begin
			(write-sample-token port (car samples))
			(write-sample-tokens port (cdr samples)))))

(define (write-sample-data port samples)
  (write-thing port "sample-data")
  (for-each (lambda (samp) (write-string port " ") (write samp port)))
  (write-thing port "\n"))

(define (write-command-args port cmd continued)
  (if (null? cmd) (write-thing port "\n")
      (begin
	(if continued (write-thing port " "))
	(write-thing port (car cmd))
	(write-command-args port (cdr cmd) #t))))

(define (write-command port cmd)
  (write-command-args port cmd #f))

(define (write-comment port text)
  (write-thing port "# ")
  (write-thing port text)
  (write-thing port "\n"))

(define (write-generated-samples port sample-generator t sample-rate length)
  (if (> length 0)
      (begin
	(write-thing port "sample-data")
	(write-sample-tokens port (sample-generator t))
	(write-thing port "\n")
	(write-generated-samples port sample-generator (+ t (/ 1 sample-rate)) sample-rate (- length 1)))))


;; Our 'synth':

(define pi 3.1415926535897932384626433)
(define 2pi (* 2 pi))

(define (sinegen t)
  (list
   (* 0.1 (sin (* t 339 2pi)))
   (* 0.1 (sin (* t 441 2pi)))))

;; Writing to out.au instead of stdout
;; Because I don't know how to put stdout into binary mode!

(define (write-sgta port generator sample-rate channel-count length)
  (write-comment port "A sine sample in SynthGen Text Audio (SGTA) format")
  (write-command port (list "sample-rate" sample-rate))
  (write-command port (list "channel-count" channel-count))
  (write-generated-samples port generator 0.0 sample-rate length))
  
(define test-sound-sample-rate 44100)
(define test-sound-channel-count 2)
(define test-sound-length 44100) ; one second of samples

(define (write-test-sound-sgta port)
  (write-sgta port sinegen test-sound-sample-rate test-sound-channel-count test-sound-length))

(write-test-sound-sgta (current-output-port))
