import os
import shutil
import fnmatch

SRC_DIR = "/Users/yuzutaru/Development/FindMyWave_MVP/FindMyWave-apps"
DEST_DIR = "/Users/yuzutaru/Development/dev-knowledge-base"

# Directories we definitely do not want to traverse
EXCLUDE_DIRS = {
    "node_modules", "build", "dist", ".turbo", ".git", ".next",
    "Pods", ".gradle", ".replit-artifact"
}

# Files we definitely do not want to copy
EXCLUDE_FILES = {
    ".DS_Store"
}

# Filename or path substrings that mean "we should copy this"
# Matches gemini and photomath/match
INCLUDE_FEATURES = [
    "gemini", "photo", "match", "math"
]

# Boilerplate configuration files or essential entry points to trigger language detection
BOILERPLATE_FILES = {
    "package.json", "tsconfig.json", "tsconfig.base.json", "build.gradle", "build.gradle.kts",
    "AndroidManifest.xml", "Podfile", "Info.plist", "settings.gradle",
    "schema.sql", "query_rls.js", "App.tsx", "main.tsx", "MainActivity.kt",
    "AppDelegate.swift", "SceneDelegate.swift", "index.ts", "server.ts",
    "CLAUDE.md", "GEMINI.md", "agents.md" # AI setup files
}

def should_copy_file(filepath):
    filename = os.path.basename(filepath)
    rel_path = os.path.relpath(filepath, SRC_DIR)
    
    # Exclude strict files and .env
    if filename in EXCLUDE_FILES or filename.startswith(".env"):
        return False
        
    # Always include AI setup files from the root or .ai directory
    if ".ai" in rel_path.split(os.sep) or ".agents" in rel_path.split(os.sep) or ".claude" in rel_path.split(os.sep):
        return True
        
    # Include boilerplate by exact name
    if filename in BOILERPLATE_FILES:
        return True
        
    # Include extensions for boilerplate configurations
    if filename.endswith(".xcworkspace") or filename.endswith(".xcodeproj"):
        return True
        
    # Include features by substring in the name or path
    # Convert to lower to be case insensitive
    lower_path = rel_path.lower()
    for feature in INCLUDE_FEATURES:
        if feature in lower_path:
            return True
            
    # Include backend supabase files (especially migrations or schemas to trigger SQL)
    if "backend/supabase" in rel_path and filename.endswith(".sql"):
        return True

    return False

def extract():
    copied_count = 0
    for root, dirs, files in os.walk(SRC_DIR):
        # Modify dirs in-place to avoid traversing excluded directories
        dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS and not d.endswith(".xcodeproj") and not d.endswith(".xcworkspace")]
        
        for file in files:
            src_file = os.path.join(root, file)
            if should_copy_file(src_file):
                rel_path = os.path.relpath(src_file, SRC_DIR)
                dest_file = os.path.join(DEST_DIR, rel_path)
                
                os.makedirs(os.path.dirname(dest_file), exist_ok=True)
                shutil.copy2(src_file, dest_file)
                copied_count += 1
                print(f"Copied: {rel_path}")
                
    print(f"\nExtraction complete! Copied {copied_count} files safely.")

if __name__ == "__main__":
    extract()
