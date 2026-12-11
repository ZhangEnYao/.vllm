# vLLM documentation

This repository pins the vLLM source that the architecture guide and the animations describe. `vllm/` is a git submodule whose recorded commit is the exact version the documentation was written against, so every commit here pairs a version of the documentation with the code it describes.

## Updating to a new upstream version

1. Pull the upstream changes in the submodule: `git -C vllm pull --ff-only`
2. Compare what changed since the pinned commit: `git diff --submodule=log vllm`
3. Update the documentation to match, then regenerate the pages with `documentation/tools/animations/build.py` and `documentation/tools/architecture/wrap.py`.
4. Commit the documentation and the new pin together: `git add vllm documentation && git commit`
