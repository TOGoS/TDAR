target_dir=build
export sgta_exe=${target_dir}/sgtatool
export sgta_self_test_exe=${target_dir}/sgtatool-self-test

${sgta_exe} ${sgta_self_test_exe}: ${target_dir}/Makefile
	${MAKE} -C ${target_dir}

${target_dir}/Makefile: CMakeLists.txt $(shell find src -name "*.cpp")
	mkdir -p ${target_dir}
	cd ${target_dir} && cmake ..

.PHONY: run-tests
run-tests: ${sgta_exe} ${sgta_self_test_exe}
	deno run \
		--allow-env \
		--allow-read=res --allow-write=temp \
		--allow-run=${sgta_exe},${sgta_self_test_exe} \
		scripts/test.ts
