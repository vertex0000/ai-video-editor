-- The template library of the editor, for the Supabase SQL Editor. Safe to run again: it never overwrites a row that is there.
-- Anyone may read the library (the editor is a public page). Nobody can change it from a browser: only the Supabase dashboard can.

create table if not exists public.templates (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{0,39}$' and id !~ '^my-'), -- "my-" is for looks saved in one browser
  kind text not null check (kind in ('caption', 'scene', 'transition')),
  name text not null check (char_length(name) between 1 and 24),
  builtin boolean not null default false, -- true: the editor has the drawing code, data only holds its settings
  position integer not null default 1000,
  hidden boolean not null default false,  -- true: not offered in the editor
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'), -- builtin false: a whole recipe, the JSON that Claude writes from a picture
  created_at timestamptz not null default now()
);

alter table public.templates enable row level security;
revoke all on public.templates from anon, authenticated;
grant select on public.templates to anon, authenticated;
drop policy if exists "Anyone can read the templates" on public.templates;
create policy "Anyone can read the templates" on public.templates for select to anon, authenticated using (true);

insert into public.templates (id, kind, name, builtin, position, data) values
  ('stack', 'caption', 'Stack', true, 10, '{"layout":"stack","font":"inter","highlight":"#d4f53c","maxWords":5,"color":"#ffffff","upper":false,"glow":0.4,"zoom":1,"whoosh":false}'),
  ('tall', 'caption', 'Tall', true, 20, '{"layout":"stack","font":"inter","highlight":"#ffffff","maxWords":5,"color":"#ffffff","upper":false,"glow":0.5,"zoom":1,"whoosh":false,"keyFont":"anton","keyUpper":true,"keyMax":0.42}'),
  ('strike', 'caption', 'Strike', true, 30, '{"layout":"stack","font":"inter","highlight":"#f03a35","maxWords":4,"color":"#ffffff","upper":false,"glow":0.1,"zoom":1,"whoosh":false,"strike":true}'),
  ('steel', 'caption', 'Steel', true, 40, '{"layout":"stack","font":"inter","highlight":"#e4e6e9","maxWords":4,"color":"#ffffff","upper":false,"glow":0.1,"zoom":1,"whoosh":false,"keyUpper":true,"metal":true}'),
  ('neon', 'caption', 'Neon', true, 50, '{"layout":"flow","font":"inter","highlight":"#2fe07a","maxWords":5,"color":"#ffffff","upper":false,"glow":1,"zoom":1,"whoosh":false}'),
  ('duo', 'caption', 'Duo', true, 60, '{"layout":"duo","font":"exo","highlight":"#ff2a2a","maxWords":5,"color":"#ffffff","upper":true,"glow":0,"zoom":1,"whoosh":false}'),
  ('curve', 'caption', 'Curve', true, 70, '{"layout":"curve","font":"serif","highlight":"#f4e61e","maxWords":8,"color":"#f4e61e","upper":false,"glow":0,"zoom":1,"whoosh":false}'),
  ('count', 'caption', 'Count', true, 80, '{"layout":"count","font":"inter","highlight":"#d4f53c","maxWords":6,"color":"#ffffff","upper":false,"glow":0.2,"zoom":1,"whoosh":false}'),
  ('punch', 'caption', 'Punch', true, 90, '{"layout":"line","font":"montserrat","highlight":"#ffd21f","maxWords":2,"color":"#ffffff","upper":true,"glow":0,"zoom":1.14,"whoosh":true,"size":0.09,"outline":0.018,"pop":1.22}'),
  ('bigword', 'caption', 'Soft', true, 100, '{"layout":"line","font":"montserrat","highlight":"#ff4d6d","maxWords":3,"color":"#ffffff","upper":false,"glow":0,"zoom":1.06,"whoosh":true,"size":0.065,"outline":0.01,"pop":1.1}'),
  ('clean', 'caption', 'Clean', true, 110, '{"layout":"line","font":"montserrat","highlight":"#ffe600","maxWords":3,"color":"#ffffff","upper":false,"glow":0,"zoom":1,"whoosh":false,"size":0.07,"outline":0.012,"pop":1.12}'),
  ('bold', 'caption', 'Bold', true, 120, '{"layout":"line","font":"montserrat","highlight":"#3cff5a","maxWords":2,"color":"#ffffff","upper":true,"glow":0,"zoom":1,"whoosh":false,"size":0.085,"outline":0.016,"pop":1.2}'),
  ('minimal', 'caption', 'Minimal', true, 130, '{"layout":"line","font":"montserrat","highlight":"#ffffff","maxWords":1,"color":"#ffffff","upper":false,"glow":0,"zoom":1,"whoosh":false,"size":0.075,"outline":0.006,"pop":1}'),
  ('boxed', 'caption', 'Boxed', true, 140, '{"layout":"line","font":"montserrat","highlight":"#ffe600","maxWords":4,"color":"#ffffff","upper":false,"glow":0,"zoom":1,"whoosh":false,"size":0.06,"outline":0,"box":true,"pop":1}'),
  ('kinetic', 'scene', 'Bold lines', true, 10, '{"group":"Text","fields":["text"],"captions":false,"look":{"bg":"#f3f0ff","color":"#5b3df5","back":"glow"},"start":{"text":"Attention\nis expensive"}}'),
  ('highlight', 'scene', 'Marker', true, 20, '{"group":"Text","fields":["text"],"captions":false,"look":{"bg":"#fbf8f0","color":"#ffd93b","back":"plain"},"start":{"text":"Read this\none more time"},"thumb":{"text":"Read\nthis twice"}}'),
  ('swap', 'scene', 'Old to new', true, 30, '{"group":"Text","fields":["text"],"captions":false,"look":{"bg":"#15171c","color":"#ff7a45","back":"plain"},"start":{"text":"Guessing\nTesting"}}'),
  ('ticker', 'scene', 'Running bands', true, 40, '{"group":"Text","fields":["text"],"captions":false,"look":{"bg":"#ffffff","color":"#f0590c","back":"plain"},"start":{"text":"Don''t scroll"}}'),
  ('quote', 'scene', 'Quote', true, 50, '{"group":"Text","fields":["text","sub"],"captions":false,"look":{"bg":"#e9f1ff","color":"#2463eb","back":"plain"},"start":{"text":"Start before you feel ready","sub":"Your name"},"thumb":{"text":"Start before you''re ready","sub":""}}'),
  ('stat', 'scene', 'Big number', true, 60, '{"group":"Numbers","fields":["text","sub"],"captions":true,"look":{"bg":"#06120c","color":"#2dff9a","back":"glow"},"start":{"text":"50%","sub":"more reach"}}'),
  ('ring', 'scene', 'Ring', true, 70, '{"group":"Numbers","fields":["text","sub"],"captions":true,"look":{"bg":"#ffffff","color":"#12b76a","back":"dots"},"start":{"text":"80%","sub":"watch without sound","y":0.37},"thumb":{"sub":""}}'),
  ('chart', 'scene', 'Chart', true, 80, '{"group":"Numbers","fields":["text","values","graph"],"captions":true,"look":{"bg":"#eef2ff","color":"#3b6cf6","back":"grid"},"start":{"text":"Growth","values":"10, 24, 38, 70","graph":"bars","tilt":0},"thumb":{"values":"24, 38, 70"}}'),
  ('price', 'scene', 'Price card', true, 90, '{"group":"Numbers","fields":["text","sub","lines"],"captions":true,"look":{"bg":"#fff1e8","color":"#f0590c","back":"plain"},"start":{"text":"₹999","sub":"Starter plan","lines":"First feature\nSecond feature\nThird feature"},"thumb":{"lines":"Feature one\nFeature two"}}'),
  ('steps', 'scene', 'Steps', true, 100, '{"group":"Lists","fields":["text","lines"],"captions":true,"look":{"bg":"#0b1020","color":"#7aa8ff","back":"glow"},"start":{"text":"How it works","lines":"Record\nEdit\nPost"},"thumb":{"text":""}}'),
  ('checklist', 'scene', 'Checklist', true, 110, '{"group":"Lists","fields":["text","lines"],"captions":true,"look":{"bg":"#e9f8ef","color":"#0f9d58","back":"plain"},"start":{"text":"Before you post","lines":"Strong hook\nClear captions\nOne call to action"},"thumb":{"text":"To do","lines":"Hook\nCaptions"}}'),
  ('compare', 'scene', 'Side by side', true, 120, '{"group":"Lists","fields":["text","lines"],"captions":true,"look":{"bg":"#f1f2f5","color":"#14161a","back":"plain"},"start":{"text":"Before | After","lines":"Slow | Fast\nMessy | Clear\nCostly | Free"},"thumb":{"lines":"Slow | Fast\nMessy | Clear"}}'),
  ('nodes', 'scene', 'Connected', true, 130, '{"group":"Lists","fields":["text","lines"],"captions":true,"look":{"bg":"#ffffff","color":"#d6336c","back":"dots"},"start":{"text":"Too many tools","lines":"Email\nSheets\nChat\nCRM\nAds\nNotes"},"thumb":{"text":"Tools","lines":"Email\nSheets\nChat\nAds"}}'),
  ('search', 'scene', 'AI search', true, 140, '{"group":"Apps","fields":["text","sub"],"captions":false,"look":{"bg":"#0d0819","color":"#b987ff","back":"glow"},"start":{"text":"How do I get more clients?","sub":"Ask anything"},"thumb":{"text":"Get clients?"}}'),
  ('alerts', 'scene', 'Notifications', true, 150, '{"group":"Apps","fields":["lines","icon"],"captions":true,"look":{"bg":"#dbe7fb","color":"#2463eb","back":"glow"},"start":{"icon":"bell","lines":"New order | Just now\nNew message | Can we talk today?\nNew follower | Say hello"},"thumb":{"lines":"New order\nNew message"}}'),
  ('phone', 'scene', 'Phone chat', true, 160, '{"group":"Apps","fields":["text","lines","sub"],"captions":false,"look":{"bg":"#ece6ff","color":"#6b4df5","back":"plain"},"start":{"text":"Customer","lines":"Hi, is this available?\n> Yes, it is!\nGreat, I want two","sub":"New order received"},"thumb":{"sub":"","size":1.6,"y":0.86}}'),
  ('orbit', 'scene', 'Floating icons', true, 170, '{"group":"Apps","fields":["text","icon","image","icons"],"captions":true,"look":{"bg":"#070c1a","color":"#4fa8ff","back":"glow"},"start":{"text":"","icon":"rocket","icons":["mail","play","message-circle","users","trending-up","globe"]}}'),
  ('screen', 'scene', 'App screen', true, 180, '{"group":"Apps","fields":["text","image"],"captions":true,"look":{"bg":"#ffe9ef","color":"#e0457b","back":"plain"},"start":{"text":"Your app","tilt":0.5},"thumb":{"text":""}}'),
  ('zoom', 'transition', 'Zoom', true, 10, '{}'),
  ('whip', 'transition', 'Whip', true, 20, '{}'),
  ('flash', 'transition', 'Flash', true, 30, '{}'),
  ('fade', 'transition', 'Fade', true, 40, '{}'),
  ('slide', 'transition', 'Slide', true, 50, '{}'),
  ('circle', 'transition', 'Circle', true, 60, '{}'),
  ('glitch', 'transition', 'Glitch', true, 70, '{}')
on conflict (id) do nothing;

-- Should show: caption 14, scene 18, transition 7
select kind, count(*) from public.templates group by kind order by kind;
