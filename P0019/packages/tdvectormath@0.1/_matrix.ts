// mat_inv.js
// matrix inverse using Crout's decomposition
// Ripped off from https://jamesmccaffrey.wordpress.com/2020/04/24/matrix-inverse-with-javascript/
// because I didn't feel like translating the math myself.

export type Matrix<T> = T[][];
export type Vector<T> = T[];

export function makeVector<T>(rowCount:number, val:T) : Vector<T> {
	const result = [];
	for( let i = 0; i < rowCount; ++i ) {
		result[i] = val;
	}
	return result;
}

export function makeMatrix<T>(rowCount:number, columnCount:number, val:T) : Matrix<T> {
	const result : Matrix<T> = [];
	for (let i = 0; i < rowCount; ++i) {
		result[i] = [];
		for (let j = 0; j < columnCount; ++j) {
			result[i][j] = val;
		}
	}
	return result;
}

export function multiply(ma:Matrix<number>, mb:Matrix<number>) {
	const aRows = ma.length;
	const aCols = ma[0].length;
	const bRows = mb.length;
	const bCols = mb[0].length;
	if (aCols != bRows) {
		throw "Non-conformable matrices";
	}

	const result = makeMatrix(aRows, bCols, 0.0);

	for (let i = 0; i < aRows; ++i) { // each row of A
		for (let j = 0; j < bCols; ++j) { // each col of B
			for (let k = 0; k < aCols; ++k) { // could use bRows
				result[i][j] += ma[i][k] * mb[k][j];
			}
		}
	}

	return result;
}

export function invert(m:Matrix<number>) : Matrix<number> {
	// assumes determinant is not 0
	// that is, the matrix does have an inverse
	const n = m.length;
	const result = makeMatrix(n, n, 0.0); // make a copy
	for (let i = 0; i < n; ++i) {
		for (let j = 0; j < n; ++j) {
			result[i][j] = m[i][j];
		}
	}

	const lum = makeMatrix(n, n, 0.0); // combined lower & upper
	const perm = makeVector(n, 0.0);	// out parameter
	decompose(m, lum, perm);	// ignore return

	const b = makeVector(n, 0.0);
	for (let i = 0; i < n; ++i) {
		for (let j = 0; j < n; ++j) {
			if (i == perm[j])
				b[j] = 1.0;
			else
				b[j] = 0.0;
		}

		const x = reduce(lum, b); // 
		for (let j = 0; j < n; ++j)
			result[j][i] = x[j];
	}
	return result;
}

export function determinant(m:Matrix<number>) : number {
	const n = m.length;
	const lum = makeMatrix(n, n, 0.0);
	const perm = makeVector(n, 0.0);
	let result = decompose(m, lum, perm);	// -1 or +1
	for (let i = 0; i < n; ++i)
		result *= lum[i][i];
	return result;
}

function decompose(m : Matrix<number>, lum : Matrix<number>, perm : Vector<number>) : number {
	// Crout's LU decomposition for matrix determinant and inverse
	// stores combined lower & upper in lum[][]
	// stores row permuations into perm[]
	// returns +1 or -1 according to even or odd perms
	// lower gets dummy 1.0s on diagonal (0.0s above)
	// upper gets lum values on diagonal (0.0s below)

	let toggle = +1; // even (+1) or odd (-1) row permutatuions
	const n = m.length;

	// make a copy of m[][] into result lum[][]
	//lum = matMake(n, n, 0.0);
	for (let i = 0; i < n; ++i) {
		for (let j = 0; j < n; ++j) {
			lum[i][j] = m[i][j];
		}
	}

	// make perm[]
	//perm = vecMake(n, 0.0);
	for (let i = 0; i < n; ++i)
		perm[i] = i;

	for (let j = 0; j < n - 1; ++j) {	// note n-1 
		let max = Math.abs(lum[j][j]);
		let piv = j;

		for (let i = j + 1; i < n; ++i) {	// pivot index
			const xij = Math.abs(lum[i][j]);
			if (xij > max) {
				max = xij;
				piv = i;
			}
		} // i

		if (piv != j) {
			const tmp = lum[piv];	// swap rows j, piv
			lum[piv] = lum[j];
			lum[j] = tmp;

			const t = perm[piv];	// swap perm elements
			perm[piv] = perm[j];
			perm[j] = t;

			toggle = -toggle;
		}

		const xjj = lum[j][j];
		if (xjj != 0.0) {	// TODO: fix bad compare here
			for (let i = j + 1; i < n; ++i) {
				const xij = lum[i][j] / xjj;
				lum[i][j] = xij;
				for (let k = j + 1; k < n; ++k) {
					lum[i][k] -= xij * lum[j][k];
				}
			}
		}

	} // j

	return toggle;	// for determinant
} // matDecompose

function reduce(lum : Matrix<number>, b : Vector<number>) // helper
{
	const n = lum.length;
	const x = makeVector(n, 0.0);
	for (let i = 0; i < n; ++i) {
		x[i] = b[i];
	}

	for (let i = 1; i < n; ++i) {
		let sum = x[i];
		for (let j = 0; j < i; ++j) {
			sum -= lum[i][j] * x[j];
		}
		x[i] = sum;
	}

	x[n - 1] /= lum[n - 1][n - 1];
	for (let i = n - 2; i >= 0; --i) {
		let sum = x[i];
		for (let j = i + 1; j < n; ++j) {
			sum -= lum[i][j] * x[j];
		}
		x[i] = sum / lum[i][i];
	}

	return x;
} // reduce
