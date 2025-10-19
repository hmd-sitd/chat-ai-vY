const fs = require('fs');
const path = require('path');

// Corrections à appliquer
const corrections = [
  // Propriétés de thème manquantes
  { from: 'theme.colors.border', to: 'theme.colors.inputBorder' },
  { from: 'currentTheme.colors.border', to: 'currentTheme.colors.inputBorder' },
  { from: 'theme.colors.backgroundLight', to: 'theme.colors.backgroundAlt' },
  { from: 'currentTheme.colors.backgroundLight', to: 'currentTheme.colors.backgroundAlt' },
  { from: 'theme.colors.warningLight', to: 'theme.colors.primaryLight' },
  { from: 'currentTheme.colors.warningLight', to: 'currentTheme.colors.primaryLight' },
  { from: 'theme.colors.successLight', to: 'theme.colors.backgroundAlt' },
  { from: 'currentTheme.colors.successLight', to: 'currentTheme.colors.backgroundAlt' },
  { from: 'theme.colors.warning', to: 'theme.colors.primary' },
  { from: 'currentTheme.colors.warning', to: 'currentTheme.colors.primary' },
  { from: 'theme.colors.infoLight', to: 'theme.colors.backgroundAlt' },
  { from: 'currentTheme.colors.infoLight', to: 'currentTheme.colors.backgroundAlt' },
  { from: 'theme.colors.info', to: 'theme.colors.textMedium' },
  { from: 'currentTheme.colors.info', to: 'currentTheme.colors.textMedium' },
  
  // Propriétés d'API
  { from: 'response.error', to: 'response.message' },
  { from: 'apiService.getChatThreads', to: 'apiService.listThreads' },
  { from: 'apiService.getChatThread', to: 'apiService.getThread' },
  { from: 'apiService.deleteChatThread', to: 'apiService.deleteThread' },
];

// Fonction pour corriger un fichier
function fixFile(filePath) {
  try {
    let content = fs.readFileSync(filePath, 'utf8');
    let modified = false;
    
    corrections.forEach(correction => {
      const regex = new RegExp(correction.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      if (content.includes(correction.from)) {
        content = content.replace(regex, correction.to);
        modified = true;
      }
    });
    
    if (modified) {
      fs.writeFileSync(filePath, content);
      console.log(`✅ Fixed: ${filePath}`);
    }
  } catch (error) {
    console.error(`❌ Error fixing ${filePath}:`, error.message);
  }
}

// Fonction pour parcourir récursivement
function walkDir(dir) {
  const files = fs.readdirSync(dir);
  
  files.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    
    if (stat.isDirectory() && !file.startsWith('.') && file !== 'node_modules') {
      walkDir(filePath);
    } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      fixFile(filePath);
    }
  });
}

console.log('🔧 Fixing all TypeScript errors...');
walkDir('./src');
console.log('✅ All fixes applied!');
