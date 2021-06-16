;; A danducer is a function that takes (state . inputs) and returns (state . outputs)
;; State can be anything.
;; Input/output lists are optionally terminated #!eof instead of (),
;; where the latter indicates 'no more values',
;; and the current function must also terminat their output with #!eof.

(define (eof? v) (eq? #!eof v))

(define (combine-danducers dda ddb)
  (lambda (#!optional
	   (state (cons (default-danducer-state dda) (default-danducer-state ddb)))
	   (inputs '()))
    (let* ((astate (car state))
	   (bstate (cdr state))
	   (aresult (dda astate inputs))
	   (bresult (ddb bstate (cdr aresult))))
      (cons (cons (car aresult) (car bresult)) (cdr bresult)))))

(define (default-danducer-state ducer)
  (let ((result (ducer)))
    (if (null? (cdr result))
	(car result)
	(error "Got output from danducer while just trying to get initial state"))))

(define (default-danducer-states ducers)
  (if (null? ducers)
      '()
      (cons (default-danducer-state (car ducers)) (default-danducer-states (cdr ducers)))))

;; Creates a function that will apply each element of ducer in order
;; The state of the chain is a list containing the state of each sub-ducer
(define (chain-danducers ducers)
  (if (null? ducers)
      ;; A chain of zero is the identity danducer!
      (lambda (#!optional
	       (state '())
	       (inputs '()))
	(cons state inputs))
      (combine-danducers (car ducers) (chain-danducers (cdr ducers)))))

;; x y     -> (x . y)
;; #!eof y -> #eof
(define (cons-unless-eof a b)
  (if (eof? a) a (cons a b)))

;; Map, but treates #!eof results as the #!eof terminator
(define (map-until-eof xform inputs)
  (cond
   ((null? inputs) '())
   ((eof? inputs) #!eof)
   (#t (cons-unless-eof (xform (car inputs)) (map-until-eof xform (cdr inputs))))))
(define (terminator list)
  (cond
   ((null? list) '())
   ((eof? list) #!eof)
   (#t (terminator (cdr list)))))

(import (chicken io))
(define (read-line-dd #!optional
		      (port (current-input-port))
		      (inputs '()))
  (cons port (map-until-eof (lambda (ignored) (read-line port)) inputs)))

(import (chicken string))
(define (append-gunk-dd #!optional
			(gunk "...gunk!")
			(items '()))
  (cons gunk (map-until-eof (lambda (x) (conc x gunk)) items)))

(define (write-line-dd #!optional
		       (port (current-output-port))
		       (lines '()))
  (cond
   ((null? lines) (cons port '()))
   ((eof? lines) (cons port #!eof))
   (#t (begin
	 (write-line (car lines) port)
	 (write-line-dd port (cdr lines))))))

(define read+gunk (chain-danducers (list read-line-dd append-gunk-dd write-line-dd)))

;;(let ((read+gunk-state (read+gunk)))
;;  (read+gunk read+gunk-state '()))

(define (run-danducer-until-eof danducer
				#!optional
				(state (default-danducer-state danducer))
				(input-values '(#f)))
  (let ((result (danducer state input-values)))
    (if (eof? (terminator (cdr result)))
	'()
	(run-danducer-until-eof danducer (car result)))))

;; (read+gunk (list (default-danducer-state read-line-dd) (default-danducer-state append-gunk-dd) (default-danducer-state write-line-dd)) '(#t #t #!eof))
;; (read+gunk (default-danducer-state read+gunk) '(#t #t #!eof))

(run-danducer-until-eof read+gunk)
