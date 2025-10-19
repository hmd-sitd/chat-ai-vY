#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// List of files that need fixing based on the grep results
const filesToFix = [
  'src/components/SettingsModal.tsx',
  'src/components/ChatInput.tsx', 
  'src/components/ProjectFilesView.tsx',
  'src/components/Header.tsx',
  'src/components/FilesView.tsx',
  'src/components/FileTable.tsx',
  'src/components/modals/ProjectMembersModal.tsx',
  'src/components/modals/SelectSourcesModal.tsx',
  'src/components/modals/CreateProjectModal.tsx',
  'src/components/FileUploadWithProcessing.tsx',
  'src/components/admin/SystemStats.tsx',
  'src/components/admin/ClientsTab.tsx',
  'src/components/admin/ProjectsTab.tsx',
  'src/components/admin/CompleteAdminView.tsx',
  'src/components/admin/UserAssignmentTab.tsx',
  'src/components/admin/ChatHistoryTab.tsx',
  'src/components/admin/UsersTab.tsx',
  'src/components/admin/RolesTab.tsx',
  'src/components/admin/RoleAssignmentModal.tsx',
  'src/components/admin/UserModal.tsx',
  'src/components/WorkspaceView.tsx',
  'src/components/SuperAdminView.tsx'
];

function fixThemeHookSyntax(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    
    // Pattern to match the problematic syntax: 
    // export default function ComponentName({
    //   const { theme } = useTheme();
    //   param1,
    //   param2
    // }: ComponentProps) {
    
    const problematicPattern = /export default function\s+(\w+)\s*\(\s*\{\s*const\s*\{\s*theme\s*\}\s*=\s*useTheme\(\);\s*([^}]*?)\s*\}:\s*(\w+)\s*\)\s*\{/gs;
    
    if (problematicPattern.test(content)) {
      console.log(`🔧 Fixing ${filePath}...`);
      
      // Replace the problematic pattern
      const fixedContent = content.replace(problematicPattern, (match, functionName, params, propsType) => {
        // Clean up the parameters (remove extra whitespace and newlines)
        const cleanParams = params.replace(/^\s*\n\s*/, '').replace(/\n\s*$/, '').trim();
        
        // Return the corrected function signature
        return `export default function ${functionName}({
  ${cleanParams}
}: ${propsType}) {
  const { theme } = useTheme();`;
      });
      
      // Write the fixed content back
      fs.writeFileSync(filePath, fixedContent, 'utf8');
      console.log(`✅ Fixed ${filePath}`);
      return true;
    } else {
      console.log(`ℹ️  No fix needed for ${filePath}`);
      return false;
    }
  } catch (error) {
    console.error(`❌ Error processing ${filePath}:`, error.message);
    return false;
  }
}

// Main execution
console.log('🚀 Starting theme hook syntax fixes...\n');

let fixedCount = 0;
filesToFix.forEach(file => {
  if (fixThemeHookSyntax(file)) {
    fixedCount++;
  }
});

console.log(`\n🎉 Fixed ${fixedCount} out of ${filesToFix.length} files`);
