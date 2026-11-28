// SPDX-License-Identifier: Apache-2.0
// Sample files of the local backend (a plain browser, no OS).
export const SAMPLE_FILES: Record<string, string> = {
  "Documents/Welcome.md":
    "# Welcome to Writer\n\nThis document lives in the **local backend** (no OS). Try _formatting_, lists and tables.\n\n- [x] open a file\n- [ ] save it as `.bdoc`\n\n| Format | Keeps |\n| --- | --- |\n| .bdoc | everything |\n| .md | most |\n",
  "Documents/notes.txt": "A plain text file.\nEach line is a paragraph.\n",
  "Documents/page.html": "<h2>An HTML page</h2><p>With <em>some</em> <strong>markup</strong>.</p>",
};
