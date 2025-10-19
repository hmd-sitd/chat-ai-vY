const fs = require('fs');
const path = require('path');

function fixThemeHooks(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  
  // Remove any misplaced useTheme hooks outside of functions
  let fixedContent = content.replace(/^\s*const\s*{\s*theme\s*}\s*=\s*useTheme\(\);\s*$/gm, '');
  
  // Find the first function component and add the hook inside it
  const functionMatch = fixedContent.match(/^(export\s+default\s+function\s+\w+[^{]*\{)/m);
  if (functionMatch) {
    const functionStart = functionMatch[1];
    const replacement = functionStart + '\n  const { theme } = useTheme();';
    fixedContent = fixedContent.replace(functionStart, replacement);
  }
  
  fs.writeFileSync(filePath, fixedContent);
  console.log(`Fixed: ${filePath}`);
}

// Find all TSX files with useTheme imports
const { execSync } = require('child_process');
const files = execSync('find src/components -name "*.tsx" -exec grep -l "useTheme" {} \\;', { encoding: 'utf8' })
  .trim()
  .split('\n')
  .filter(f => f);

files.forEach(fixThemeHooks);
console.log('All theme hooks fixed!');
