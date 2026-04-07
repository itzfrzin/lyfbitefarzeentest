import os
import glob

html_files = glob.glob('*.html')

for filepath in html_files:
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
        
    original = content
    # 1. Fix the settings icon
    content = content.replace('href="index.html#settings-section" class="nav-settings"', 'href="settings.html" class="nav-settings"')
    content = content.replace('href="#settings" class="nav-settings"', 'href="settings.html" class="nav-settings"')
    
    # 2. Remove the Reviews nav link
    lines = content.split('\n')
    lines = [line for line in lines if '<a href="reviews.html"' not in line]
    content = '\n'.join(lines)
    
    if content != original:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)
        print(f"Updated {filepath}")
