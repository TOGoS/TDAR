;; Okay what am I trying to do?
;; A: Take a simple hardcoded TOGVM RDF expression
;; And compile it to C++.

(define rdf-type 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type)
(define rdf-list 'http://www.w3.org/1999/02/22-rdf-syntax-ns#list)
(define rdf-nil-list 'http://www.w3.org/1999/02/22-rdf-syntax-ns#nil)
(define rdf-type-is-list (cons rdf-type rdf-list))

(define (to-rdf-list list)
  (if (eq? list '())
      rdf-nil-list
      (list
       rdf-type-is-list
       (cons 'http://www.w3.org/1999/02/22-rdf-syntax-ns#first (car list))
       (cons 'http://www.w3.org/1999/02/22-rdf-syntax-ns#rest (to-rdf-list (cdr list))))))

(define (rdf-record attr-alist) attr-alist) ;; For now it's just list; may wrap in RDFObject class later

(define (togvm-literal-number number)
  (list
   (cons rdf-type 'http://ns.nuke24.net/TOGVM/Expression/LiteralNumber)
   (cons 'http://ns.nuke24.net/TOGVM/Expression/literalValue number)))

(define (togvm-funcapp funcname arg-expressions)
  (list
   (cons rdf-type togvm-funcapp-type)
   (cons 'http://ns.nuke24.net/TOGVM/Expression/functionName funcname)
   (cons 'http://ns.nuke24.net/TOGVM/Expression/arguments (to-rdf-list arg-expressions))))

(define (togvm-eval-literal-number expr)
  (let ((value (alist-ref 'http://ns.nuke24.net/TOGVM/Expression/literalValue expr)))
    (cond
     ((number? value) value)
     ((string? value) (string->number value))
     (error "Don't know how to treat literal as number" value))))

(define eval-functions-by-type
  (list
   (cons 'http://ns.nuke24.net/TOGVM/Expression/LiteralNumber togvm-eval-literal-number)))

(define (togvm-eval expr)
  (let* ((type (alist-ref rdf-type expr))
	 (evaller (alist-ref type eval-functions-by-type)))
    (cond ((eq? #f type) (error "Expression lacks type" expr))
	  ((not (eq? #f evaller)) (evaller expr))
	  ((#t (error "Unsupported expression type for eval" type))))))

(print "eval result: " (togvm-eval (togvm-literal-number 5)))
