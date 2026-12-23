---
name: rethink
description: Stop patching and find the real cause of a bug that keeps coming back. Use when the user says they are stuck, going in circles, or that repeated fixes have not worked.
---

# Rethink

The fixes so far have not worked. Do not edit any code yet.

1. List each fix already tried for this problem and why it did not work.
2. Name the assumption those fixes shared. It is probably wrong.
3. Find the real cause with evidence. Read the code involved again from the
   start, reproduce the problem, or add a log line. Check that the code being
   edited is the code that actually runs: right file, right branch, no old
   build or cache.
4. Tell the user in two or three plain sentences, with no jargon, what was
   being missed and what you will do instead.

Then make one fix for that cause, and check that it works before saying it is
done. If you cannot check it, say so and tell the user exactly what to click.
