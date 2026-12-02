#!/usr/bin/env python3
"""Tell macOS that Plumb opens .plumb files, so double-clicking one in Finder opens it in Plumb.

Adds a document type and an exported file type (com.etienne.plumb.project) to Plumb.app's Info.plist.
Safe to run again: it replaces its own entries. Keeps the original as Info.plist.orig the first time.
Usage: python3 add-document-type.py /path/to/Plumb.app
After running, quit and reopen Plumb so macOS picks up the change."""
import plistlib, shutil, sys, os

app = sys.argv[1] if len(sys.argv) > 1 else 'Plumb.app'
p = os.path.join(app, 'Contents', 'Info.plist')
if not os.path.exists(p + '.orig'): shutil.copy2(p, p + '.orig')
with open(p, 'rb') as f: info = plistlib.load(f)

UTI = 'com.etienne.plumb.project'
info['CFBundleDocumentTypes'] = [d for d in info.get('CFBundleDocumentTypes', []) if UTI not in d.get('LSItemContentTypes', [])] + [{
    'CFBundleTypeName': 'Plumb project',
    'CFBundleTypeRole': 'Editor',
    'LSHandlerRank': 'Owner',
    'LSItemContentTypes': [UTI],
    'CFBundleTypeExtensions': ['plumb'],
    'CFBundleTypeIconFile': info.get('CFBundleIconFile', 'electron.icns'),
}]
info['UTExportedTypeDeclarations'] = [d for d in info.get('UTExportedTypeDeclarations', []) if d.get('UTTypeIdentifier') != UTI] + [{
    'UTTypeIdentifier': UTI,
    'UTTypeDescription': 'Plumb project',
    'UTTypeConformsTo': ['public.data', 'public.content'],
    'UTTypeTagSpecification': {'public.filename-extension': ['plumb'], 'public.mime-type': ['application/x-plumb']},
}]
with open(p + '.tmp', 'wb') as f: plistlib.dump(info, f)
os.replace(p + '.tmp', p)
print('Plumb now opens .plumb files:', p)
