#!/bin/sh
# Wait for Postgres to be ready, push schema, then start app
echo "⏳ Waiting for database..."
for i in $(seq 1 30); do
  if node -e "const{Client}=require('pg');const c=new Client(process.env.DATABASE_URL);c.connect().then(()=>{c.end();process.exit(0)}).catch(()=>process.exit(1))" 2>/dev/null; then
    echo "✅ Database ready!"
    break
  fi
  echo "  Retry $i/30..."
  sleep 2
done

# Run migrations
if [ -f prisma/migration.sql ]; then
  echo "🔄 Running migrations..."
  NODE_TLS_REJECT_UNAUTHORIZED=0 node -e "
    const{Client}=require('pg');
    const fs=require('fs');
    const sql=fs.readFileSync('prisma/migration.sql','utf8');
    const c=new Client(process.env.DATABASE_URL);
    c.connect()
      .then(async()=>{
        const stmts=sql.split(';').map(s=>s.trim()).filter(s=>s.length>0&&!s.startsWith('--'));
        for(const stmt of stmts){
          try{await c.query(stmt);console.log('  ✓',stmt.slice(0,60))}catch(e){
            if(!e.message.includes('already exists'))console.log('  skip:',e.message.slice(0,80));
          }
        }
        console.log('✅ Migrations done');
        c.end();
      })
      .catch(e=>{console.error('⚠️ Migration error:',e.message);c.end()})
  "
fi

echo "📦 Pushing schema..."
if [ -f prisma/init.sql ]; then
  node -e "
    const{Client}=require('pg');
    const fs=require('fs');
    const sql=fs.readFileSync('prisma/init.sql','utf8');
    const c=new Client(process.env.DATABASE_URL);
    c.connect()
      .then(async()=>{
        const stmts=sql.split(';').map(s=>s.trim()).filter(s=>s.length>0);
        for(const stmt of stmts){
          try{await c.query(stmt)}catch(e){
            if(!e.message.includes('already exists'))console.log('  skip:',e.message.slice(0,80));
          }
        }
        console.log('✅ Schema applied!');
        c.end();
      })
      .catch(e=>{console.error('⚠️ Schema error:',e.message);c.end()})
  "
else
  echo "⚠️ No init.sql found, skipping"
fi

echo "🌱 Checking if seed is needed..."
if [ -f prisma/seed.sql ]; then
  node -e "
    const{Client}=require('pg');
    const fs=require('fs');
    const c=new Client(process.env.DATABASE_URL);
    c.connect()
      .then(async()=>{
        const res=await c.query('SELECT count(*)::int AS cnt FROM \"Admin\"').catch(()=>({rows:[{cnt:0}]}));
        if(res.rows[0].cnt>0){
          console.log('✅ Data exists, skipping seed.');
          c.end();
          return;
        }
        console.log('🌱 First boot — seeding data...');

        // Create super admin from env vars
        const username=process.env.SUPER_ADMIN_USERNAME||'sckadmin';
        const password=process.env.SUPER_ADMIN_PASSWORD||'Admin@123';
        const bcrypt=require('bcryptjs');
        const hash=await bcrypt.hash(password,10);
        await c.query(
          'INSERT INTO \"Admin\" (id,username,password,role,name) VALUES (gen_random_uuid(),\$1,\$2,\$3,\$4) ON CONFLICT (username) DO NOTHING',
          [username,hash,'admin','Super Admin']
        );
        console.log('✅ Super admin created: '+username);

        // Run seed.sql for branches, products, stock
        const sql=fs.readFileSync('prisma/seed.sql','utf8');
        const stmts=sql.split(';').map(s=>s.trim()).filter(s=>s.length>0);
        for(const stmt of stmts){
          try{await c.query(stmt)}catch(e){
            if(!e.message.includes('already exists')&&!e.message.includes('duplicate key'))console.log('  seed skip:',e.message.slice(0,80));
          }
        }
        console.log('✅ Seed complete!');
        c.end();
      })
      .catch(e=>{console.error('⚠️ Seed error:',e.message);c.end()})
  "
else
  echo "⚠️ No seed.sql found, skipping"
fi

echo "🚀 Starting app..."
exec node server.js
