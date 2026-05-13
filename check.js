const { execSync } = require('child_process');
try {
  console.log('Python version:', execSync('python3 --version').toString());
  console.log('Pip version:', execSync('pip3 --version').toString());
} catch (e) {
  console.error('Error:', e.message);
}
