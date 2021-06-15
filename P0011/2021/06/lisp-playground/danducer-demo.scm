;; A danducer is a function that takes (state . inputs) and returns (state . outputs)
;; State can be anything.

(define (combine-danducers dda ddb)
  (lambda (state inputs)
    (let* ((astate (car state))
	   (bstate (cdr state))
	   (aresult (dda astate inputs))
	   (bresult (ddb bstate (cdr aresult))))
      (values (cons (car aresult) (car bresult)) (cdr bresult)))))

(define (chain-danducers ducers)
  (if (eq? '() ducers)
      (lambda (state inputs) (cons state inputs))
      (combine-danducers (car ducers) (chain-danducers (cdr ducers)))))
      

(import (chicken io))
(define (read-line-dd port _) (cons port (list (read-line port))))

(import (chicken string))
(define (append-gunk-dd gunk items) (cons gunk (map (lambda (x) (conc x gunk)) items)))

(define (write-line-dd port lines)
  (if (eq? '() lines)
      (cons port '())
      (begin
	(write-line (car lines) port)
	(write-line-dd port (cdr lines)))))


(define read+gunk (chain-danducers (list read-line-dd append-gunk-dd write-line-dd)))

(read+gunk (list (current-input-port) "-wopr" (current-output-port)) '())
