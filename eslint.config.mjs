import parser from '@typescript-eslint/parser'
export default [{ignores:['docs/**','**/node_modules/**','**/dist/**','.run/**']},{files:['**/*.{ts,tsx,mjs,js,cjs,jsx,mts,cts}'],languageOptions:{parser},rules:{'no-debugger':'error','no-constant-condition':'error','no-eval':'error'}}]
