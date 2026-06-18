const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(file));
    } else {
      if (file.endsWith('.ts')) {
        results.push(file);
      }
    }
  });
  return results;
}

const files = walk('backend/supabase/functions');

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  const original = content;
  content = content.replace(
    /"Access-Control-Allow-Headers": "authorization, apikey, content-type"/g,
    '"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"'
  );
  content = content.replace(
    /"Access-Control-Allow-Headers": "authorization, apikey, content-type, stripe-signature"/g,
    '"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature"'
  );
  content = content.replace(
    /"Access-Control-Allow-Headers": "authorization, apikey, content-type, x-callback-token"/g,
    '"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-callback-token"'
  );
  if (original !== content) {
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Updated ${file}`);
  }
});
