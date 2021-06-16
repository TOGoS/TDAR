(import srfi-4)
(import byte-blob)
(import endian-blob)

(define au-magic-number #x2e736e64)
(define au-header-length 24)
(define f32-au-format-id 6)
(define sample-rate 44100)
(define channel-count 2)

(define (make-au-header sample-rate channel-count length)
  (let* ((words (list
		 #x2e736e64 au-header-length (* length channel-count 4)
		 f32-au-format-id sample-rate channel-count))
	 (wordvec (list->u32vector words))
	 (wordeb (u32vector->endian-blob wordvec MSB))
	 (blob (endian-blob->byte-blob wordeb)))
    blob))

(define (emit-audio port sample-generator t length)
  (if (> length 0)
      (begin
	(let* ((samples (sample-generator t))
	       (sampvec (list->f32vector samples))
	       (sampeb (f32vector->endian-blob sampvec MSB))
	       (sampblob (endian-blob->byte-blob sampeb)))
	  (byte-blob-write port sampblob))
	(emit-audio port sample-generator (+ t (/ 1 sample-rate)) (- length 1)))))

(define pi 3.1415926535897932384626433)
(define 2pi (* 2 pi))

(define (sinegen t)
  (list
   (* 0.1 (sin (* t 339 2pi)))
   (* 0.1 (sin (* t 441 2pi)))))

;; Writing to out.au instead of stdout
;; Because I don't know how to put stdout into binary mode!

(define length-to-write 44100) ; one second of samples

(call-with-output-file "out.au" (lambda (stdout)
				  (byte-blob-write stdout (make-au-header sample-rate channel-count length-to-write))
				  (emit-audio stdout sinegen 0.0 length-to-write)) #:binary)
