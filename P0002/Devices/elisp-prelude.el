; Want to evalueage synthgen2100 expressions in emacs lisp?
; eval this buffer first.
; (eval-buffer)

(defun sg:to-bool (b) (and b (not (equal b 0)))) (sg:to-bool 1)
(defun sg:to-num (n) (if (numberp n) n (or (and n 1) 0)))
(defun sg:and-list (list)
  (if list
      (and (sg:to-bool (car list)) (sg:and-list (cdr list)))
    t))
(defun sg:and (&rest args) (sg:to-num (sg:and-list args)))
(defun sg:or-list (list)
  (if list
      (or (sg:to-bool (car list)) (sg:or-list (cdr list)))
    nil))
(defun sg:or (&rest args) (sg:to-num (sg:or-list args)))
(defun sg:le (a b) (sg:to-num (<= a b)))
(defun sg:lt (a b) (sg:to-num (< a b)))
(defun sg:ge (a b) (sg:to-num (>= a b)))
(defun sg:gt (a b) (sg:to-num (> a b)))
(defun sg:eq (a b) (sg:to-num (= a b)))
(defun sg:exponentiate (a b) (expt a b))
