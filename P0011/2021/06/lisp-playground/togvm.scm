;; Okay what am I trying to do?
;; A: Take a simple hardcoded TOGVM RDF expression
;; And compile it to C++.

;; Conventions for variables:
;; ...-type names a type
;; ...-attr names an attribute
;; ..attribute..-is-..value.. is an (attribute . value) pair


;; Scheme representations of RDF/TOGVM data types:
;; - rdf-object records represent the subject described by the alist inside the object
;; - symbols represent the thing named by the symbol
;; - strings, numbers, #t, and #f represent themselves
;; - 'complex atomic values' (e.g. strings with language or datatype attached) can be represented using RDF,
;;   with thes simple representation of the value being in http://www.w3.org/1999/02/22-rdf-syntax-ns#value
;;   (see https://www.w3.org/TR/rdf-primer/#rdfvalue)

(import (chicken string))
(import (chicken format)) ;; For fprintf, used by rdf-object printer

;; RDF terms
(define rdf-type-attr 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type)
(define rdf-list-type 'http://www.w3.org/1999/02/22-rdf-syntax-ns#list)
(define rdf-nil-list 'http://www.w3.org/1999/02/22-rdf-syntax-ns#nil)
(define rdf-type-is-list (cons rdf-type-attr rdf-list-type))

;; TOGVM terms
(define togvm-funcapp-type 'http://ns.nuke24.net/TOGVM/Expression/FunctionApplication)
(define togvm-literal-number-type 'http://ns.nuke24.net/TOGVM/Expression/LiteralNumber)
(define togvm-literal-string-type 'http://ns.nuke24.net/TOGVM/Expression/LiteralString)
(define togvm-literal-value-attr 'http://ns.nuke24.net/TOGVM/Expression/literalValue)
(define togvm-arguments-type 'http://ns.nuke24.net/TOGVM/Arguments)
(define togvm-named-value 'http://ns.nuke24.net/TOGVM/NamedValue)
(define togvm-arguments-positional-arguments-attr 'http://ns.nuke24.net/TOGVM/Arguments/positionalArguments) ; A list of values
(define togvm-arguments-named-arguments-attr 'http://ns.nuke24.net/TOGVM/Arguments/namedArguments) ; A list of NamedValue objects

(define-record-type rdf-object (make-rdf-object attribute-alist) rdf-object? (attribute-alist rdf-object-attribute-alist))
(set-record-printer! rdf-object (lambda (obj out) (fprintf out "#,(rdf-object ~S)" (rdf-object-attribute-alist obj))))

(define (assert-rdf-object obj ctx)
  (if (not (rdf-object? obj))
      (error ctx ": expected RDF object, but got" obj)))
  

(define (rdf-obj . attrs)
  (make-rdf-object attrs))
(define (rdf-get-attr attr obj #!optional (default #f))
  (if (rdf-object? obj)
      (alist-ref attr (rdf-object-attribute-alist obj) eq? default)
      #f))


(define (assert-arguments-object obj ctx)
  (if (not (rdf-object? obj))
      (error ctx ": expected arguments RDF object, but got" obj))
  (if (not (eq? togvm-arguments-type (rdf-get-attr rdf-type-attr obj)))
      (error ctx ": expected " togvm-arguments-type " but got " (rdf-get-attr rdf-type-attr obj))))

  

(define (list->rdf list)
  (if (eq? list '())
      rdf-nil-list
      (rdf-obj
       rdf-type-is-list
       (cons 'http://www.w3.org/1999/02/22-rdf-syntax-ns#first (car list))
       (cons 'http://www.w3.org/1999/02/22-rdf-syntax-ns#rest (list->rdf (cdr list))))))

;; Scheme value to its RDF representation
(define (value->rdf value)
  (cond ((list? value) (list->rdf value))
	(#t value)))
;; Any RDF types that have scheme equivalents, turn into that
(define (rdf->scheme-value rdfobj)
  (cond ((eq? rdf-list-type (rdf-get-attr rdf-type-attr rdfobj))
	 (rdf->list rdfobj))
	(#t rdfobj)))

(define (rdf-record attr-alist) attr-alist) ;; For now it's just list; may wrap in RDFObject class later

(define (togvm-literal-number number)
  (rdf-obj
   (cons rdf-type-attr togvm-literal-number-type)
   (cons togvm-literal-value-attr number)))

(define (togvm-literal-string string)
  (rdf-obj
   (cons rdf-type-attr togvm-literal-string-type)
   (cons togvm-literal-value-attr string)))

(define (togvm-funcapp funcname arg-expressions)
  (if (symbol? funcname)
      (rdf-obj
       (cons rdf-type-attr togvm-funcapp-type)
       (cons 'http://ns.nuke24.net/TOGVM/Expression/FunctionApplication/function funcname)
       (cons 'http://ns.nuke24.net/TOGVM/Expression/FunctionApplication/argumentExpressions (list->rdf arg-expressions)))
      ;; TODO: Support function expressions, etc
      (error "Funcname must be a symbol, but got" funcname)))
  

(define (rdf->list rl)
  (cond ((eq? rdf-nil-list rl) '())
	((eq? rdf-list-type (rdf-get-attr rdf-type-attr rl))
	 (cons
	  (rdf-get-attr 'http://www.w3.org/1999/02/22-rdf-syntax-ns#first rl)
	  (rdf->list (rdf-get-attr 'http://www.w3.org/1999/02/22-rdf-syntax-ns#rest rl))))
	(#t (error "rdf->list: Don't know how to convert to list" rl))))

;; Extract positional argument list from arguments object
(define (togvm-arguments->positional-values arg)
  (assert-rdf-object arg "togvm-arguments->positional-values")
  ;;(print "Attempting to extract positional arguments from " arg)
  (rdf->list
   (rdf-get-attr 'http://ns.nuke24.net/TOGVM/Arguments/positionalArguments arg rdf-nil-list)))

(define (togvm-arguments->first-positional-value arg)
  (let ((values (togvm-arguments->positional-values arg)))
    (if (eq? '() values)
	#f
	(car values))))

;; Convert positional arguments to scheme values
(define (togvm-arguments->positional-scheme-values arg)
  (assert-rdf-object arg "togvm-positional-arguments-to-values")
  (map rdf->scheme-value (togvm-arguments->positional-values arg)))

(define (values->togvm-arg . values)
  (rdf-obj
   (cons 'http://ns.nuke24.net/TOGVM/Arguments/positionalArguments (list->rdf (map value->rdf values)))))

;; Functions return an arguments object
(define (togvm-add arg)
  (assert-arguments-object arg "togvm-add")
  (values->togvm-arg (apply + (togvm-arguments->positional-values arg))))

(define (togvm-concat arg)
  (assert-arguments-object arg "togvm-concat")
  (values->togvm-arg (apply conc (togvm-arguments->positional-values arg))))

(define togvm-function-implementations
  (list
   (cons 'http://ns.nuke24.net/TOGVM/Functions/Concatenate togvm-concat)
   (cons 'http://ns.nuke24.net/TOGVM/Functions/Add togvm-add)))

(define (togvm-apply-function func arg)
  (if (procedure? func)
      (togvm-arguments->first-positional-value (func arg))
      (error "togvm-apply-function doesn't know how to apply" func)))

(define (get-togvm-function-implementation funcsym ctx)
  ;; TODO look in context
  (alist-ref funcsym togvm-function-implementations))

(define (get-togvm-function-application-function expr ctx)
  (let ((funclit (rdf-get-attr 'http://ns.nuke24.net/TOGVM/Expression/FunctionApplication/function expr)))
    (if (symbol? funclit)
	(get-togvm-function-implementation funclit ctx)
	(error "Function application does not indicate 'function'" expr))))

;; So, uh, what does an arguments object look like
;; NamedArguments {
;;   positionalArguments: List<RDFObject>
;;   namedArguments: List<NamedValue>
;; }

(define (togvm-construct-arguments arg-expressions ctx)
  (let* ((arg-expressions (rdf->list arg-expressions))
	 (positional-values (map (lambda (e) (togvm-eval e ctx)) arg-expressions ))) ;; todo handle named ones
    (rdf-obj
     (cons rdf-type-attr togvm-arguments-type)
     ;; TODO: NamedValue expressions should become NamedValue objects
     (cons togvm-arguments-positional-arguments-attr (list->rdf positional-values)))))

(define (get-togvm-function-application-argument-object expr ctx)
  (let ((arges (rdf-get-attr 'http://ns.nuke24.net/TOGVM/Expression/FunctionApplication/argumentExpressions expr))
	(arge (rdf-get-attr 'http://ns.nuke24.net/TOGVM/Expression/FunctionApplication/argumentExpression expr)))
    (cond ((not (eq? #f arge))
	   (togvm-eval arge ctx))
	  ((not (eq? #f arges))
	   (togvm-construct-arguments arges ctx))
	  (#t (error "Function application does not indicate a 'argumentExpression' or 'argumentExpressions'" expr)))))
      
(define (togvm-eval-function-application expr ctx)
  (let ((togvm-func (get-togvm-function-application-function expr ctx))
	(arge (get-togvm-function-application-argument-object expr ctx)))
    (togvm-apply-function togvm-func arge)))
    
(define (togvm-eval-literal-number expr ctx)
  (let ((value (rdf-get-attr togvm-literal-value-attr expr)))
    (cond
     ((number? value) value)
     ((string? value) (string->number value))
     (error "Don't know how to treat literal as number" value))))

(define (togvm-eval-literal-string expr ctx)
  (let ((value (rdf-get-attr togvm-literal-value-attr expr)))
    (->string value)))

(define eval-functions-by-type
  (list
   (cons togvm-literal-number-type togvm-eval-literal-number)
   (cons togvm-literal-string-type togvm-eval-literal-string)
   (cons togvm-funcapp-type togvm-eval-function-application)))

(define (togvm-eval expr ctx)
  ;; TODO: Eval symbols by looking up in...current variable scope, I guess.
  (let* ((type (rdf-get-attr rdf-type-attr expr))
	 (evaller (alist-ref type eval-functions-by-type)))
    (cond ((eq? #f type) (error "Expression lacks type" expr))
	  ((not (eq? #f evaller)) (evaller expr ctx))
	  ((#t (error "Unsupported expression type for eval" type))))))


(define togvm-default-ctx #:ctx-placeholder)
(assert (equal? 5 (togvm-eval (togvm-literal-number 5) togvm-default-ctx)))
(assert (equal? 5 (togvm-eval (togvm-literal-number "5") togvm-default-ctx)))
(assert (equal? 13 (togvm-eval (togvm-funcapp 'http://ns.nuke24.net/TOGVM/Functions/Add (list (togvm-literal-number 5) (togvm-literal-number 8))) togvm-default-ctx)))
(assert (equal? "abc" (togvm-eval (togvm-funcapp 'http://ns.nuke24.net/TOGVM/Functions/Concatenate (list (togvm-literal-string "a") (togvm-literal-string "b") (togvm-literal-string "c"))) togvm-default-ctx)))
