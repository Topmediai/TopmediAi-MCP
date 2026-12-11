"""Offline pre-submission checks. No network, uploads, generation or visual analysis."""
import hashlib
import json
import math
from pathlib import Path
import re
import sys

REQUIRED = {'product','logo','santa','elf_lead','elf_helper','elf_reaction',
            'elf_leader','employee','scene','scale'}

def request_digest(request):
    """Bind approval to exact estimate arguments, including reference order."""
    encoded=json.dumps(request,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False)
    return hashlib.sha256(encoded.encode('utf-8')).hexdigest()

def validate_production_gate(p, byid, order, refs, prompt, check):
    request=p.get('video_request',{})
    check(isinstance(request,dict) and bool(request),'missing actual video request')
    if not isinstance(request,dict): request={}
    check(request.get('content')==prompt,'video request prompt mismatch')
    check(request.get('reference_images')==refs,'video request reference mismatch')
    check(request.get('real_duration')==p.get('target_seconds') and
          request.get('operation') in ('reference_to_video','omni_reference_to_video'),
          'video request duration/operation mismatch')
    check(all(type(request.get(k)) is int for k in ('model_type','mode','duration','aspect_ratio')),
          'missing video model/settings')
    gate=p.get('production_gate',{})
    if not isinstance(gate,dict): gate={}
    preview_id=gate.get('preview_asset_id')
    preview=byid.get(preview_id,{}) if isinstance(preview_id,str) else {}
    check(preview_id in order and preview.get('approved') is True,
          'preview must be an approved submitted reference')
    preview_sha=gate.get('preview_sha256')
    check(isinstance(preview_sha,str) and bool(re.fullmatch(r'[0-9a-f]{64}',preview_sha)) and
          preview_sha==preview.get('sha256'),'preview digest mismatch')
    check(bool(gate.get('quote_id')) and bool(gate.get('plan_id')),'missing live quote/plan record')
    cost=gate.get('estimated_flow_credits')
    check(type(cost) in (int,float) and math.isfinite(cost) and cost>=0,
          'unknown/invalid flow credit estimate')
    approval=gate.get('approval',{})
    if not isinstance(approval,dict): approval={}
    status=approval.get('status')
    check(status in ('user_confirmed','prior_explicit_authorization') and bool(approval.get('evidence')),
          'missing preview/cost authorization')
    check(approval.get('preview_sha256')==preview_sha and bool(preview_sha),
          'approved preview mismatch')
    check(approval.get('request_sha256')==request_digest(request),
          'approved video request digest mismatch')
    check(bool(gate.get('quote_id')) and approval.get('quote_id')==gate.get('quote_id') and
          bool(gate.get('plan_id')) and approval.get('plan_id')==gate.get('plan_id'),
          'approved quote/plan mismatch')
    check(type(approval.get('estimated_flow_credits')) in (int,float) and
          approval.get('estimated_flow_credits')==cost,'approved flow cost mismatch')
    if status=='prior_explicit_authorization':
        check(bool(approval.get('scope_evidence')),'missing prior authorization scope')

def request_audio_enabled(p):
    return p.get('video_request',{}).get('generate_audio') is True

def validate(p, base):
    errors=[]
    def check(ok, msg):
        if not ok: errors.append(msg)
    project=p.get('project_id')
    check(bool(project), 'missing project_id')
    check(p.get('target_seconds') in (27,30), 'production branch requires 30 seconds or user-selected 27 seconds')
    check(p.get('reference_policy')=='project_specific', 'wrong reference policy')
    prompt=p.get('prompt','')
    check(isinstance(prompt,str) and 0<len(prompt)<=10000, 'invalid prompt length')
    if not isinstance(prompt,str): prompt=''
    check(p.get('prompt_sha256')==hashlib.sha256(prompt.encode()).hexdigest(), 'actual prompt digest mismatch')
    assets=p.get('assets',[])
    check(isinstance(assets,list), 'assets must be list')
    if not isinstance(assets,list): assets=[]
    byid={a.get('asset_id'):a for a in assets if isinstance(a,dict)}
    check(len(byid)==len(assets) and None not in byid,'duplicate or missing asset ID')
    order=p.get('reference_order',[])
    check(p.get('transport', 'local') == 'local', 'expected local image references')
    refs = p.get('reference_images', [])
    check(bool(order) and len(order)==len(set(order)), 'empty/duplicate reference order')
    check(len(order)==len(refs), 'reference list length mismatch')
    uploads=p.get('upload_records',[])
    records={u.get('asset_id'):u for u in uploads if isinstance(u,dict)}
    covered=set()
    visited = set()
    def provenance(aid, trail):
        check(aid not in trail,'cyclic provenance')
        if aid in trail or aid in visited: return
        a=byid.get(aid)
        if not a:
            check(False,'missing provenance asset: '+str(aid)); return
        check(a.get('class') in ('C','D'),'source-case or invalid asset class: '+str(aid))
        check(a.get('project_id')==project,'foreign project asset: '+str(aid))
        for parent in a.get('parents',[]): provenance(parent,trail|{aid})
        visited.add(aid)
    for i,aid in enumerate(order):
        a=byid.get(aid)
        if not a:
            check(False,'missing reference asset: '+str(aid)); continue
        provenance(aid,set())
        check(a.get('approved') is True and bool(a.get('review_evidence')), 'unreviewed reference: '+aid)
        covered.update(a.get('covers',[]))
        ref = refs[i] if i < len(refs) else {}
        identity = ref.get('reference_image_id')
        path=a.get('path')
        if not isinstance(path,str) or not path:
            check(False,'missing local path: '+aid); continue
        rel=Path(path)
        if rel.is_absolute() or re.match(r'^[A-Za-z]:',path) or path.startswith(('\\\\','/')) or '..' in re.split(r'[\\/]',path):
            check(False,'asset path must stay relative to packet directory: '+aid); continue
        f=Path(base)/rel
        try:
            inside=f.resolve().is_relative_to(Path(base).resolve())
        except (OSError,ValueError): inside=False
        if not inside:
            check(False,'asset path escapes packet directory: '+aid); continue
        try: actual=hashlib.sha256(f.read_bytes()).hexdigest()
        except OSError:
            check(False,'missing/unreadable local file: '+aid); continue
        check(actual==a.get('sha256'),'local file digest mismatch: '+aid)
        u=records.get(aid,{})
        check(bool(identity), 'missing uploaded reference: '+aid)
        check(u.get('reference_image_id')==identity and
              u.get('sha256')==actual and u.get('project_id')==project,
              'upload/local mapping mismatch: '+aid)
    check(REQUIRED<=covered,'missing production coverage: '+','.join(sorted(REQUIRED-covered)))
    ids=[r.get('reference_image_id') for r in refs]
    check(len(ids)==len(set(ids)), 'duplicate uploaded reference ID')
    tags=[int(n) for n in re.findall(r'@Image(\d+)',prompt)]
    check(bool(tags) and all(1<=n<=len(refs) for n in tags), 'invalid/missing prompt reference tags')
    check(set(tags)==set(range(1,len(refs)+1)), 'unmapped actual reference')
    for key in ('aesthetics','scale','lighting','product','product_scale','interaction'):
        r=p.get('reviews',{}).get(key,{})
        check(r.get('approved') is True and bool(r.get('evidence')), 'missing '+key+' visual review')
    scale=p.get('reviews',{}).get('scale',{})
    check(scale.get('knee_and_ankle_visible') is True and scale.get('same_ground_and_depth') is True,
          'scale evidence lacks anatomical landmarks/common plane')
    check(scale.get('santa_standing') is True and scale.get('elves_empty_handed') is True,
          'scale evidence lacks standing/empty-handed check')
    product_scale=p.get('reviews',{}).get('product_scale',{})
    check(product_scale.get('basis') in ('user_supplied','production_estimate') and
          bool(product_scale.get('dimensions_or_relative_size')),
          'missing product size basis')
    vo=p.get('audio',{}).get('voiceover',{})
    check(vo.get('enabled') is True and vo.get('accent')=='British English','missing British brand voiceover')
    lines=vo.get('lines',[])
    check(len(lines)==2 and all(isinstance(s,str) and s.strip() and s in prompt for s in lines),
          'product title/slogan voiceover not present in actual prompt')
    low=prompt.lower()
    check('voiceover' in low and 'british english' in low,'voiceover direction absent from actual prompt')
    check(not any(t in low for t in ('no additional narrator','no voiceover','no narration')),
          'conflicting no-narrator instruction')
    brand=p.get('brand',{})
    title=p.get('product_title')
    check(isinstance(title,str) and bool(title.strip()) and title in prompt,
          'missing current product title')
    check(isinstance(brand,dict) and bool(brand.get('name')) and brand.get('name','') in prompt and
          bool(brand.get('slogan')), 'missing current brand/slogan')
    if isinstance(brand,dict):
        check(lines==[title,brand.get('slogan')], 'voiceover must match current product title and user slogan')
    check(request_audio_enabled(p), 'video sound must include dialogue and voiceover')
    music=p.get('audio',{}).get('music',{})
    if not music.get('override_evidence'):
        check(music.get('enabled') is True and
              music.get('style')=='light_vintage_christmas_swing' and
              music.get('bpm')==108 and music.get('meter')=='4/4' and
              music.get('instrumental') is True and music.get('duck_under_speech') is True and
              bool(music.get('evidence')), 'missing Christmas Swing music/speech balance design')
    else:
        check(type(music.get('enabled')) is bool and bool(music.get('evidence')),
              'music override missing setting/evidence')
    ending=p.get('endcard',{})
    if not p.get('endcard_override_evidence'):
        check(ending.get('background')=='blurred_live_action_shop' and
              all(ending.get(k) is True for k in ('product_visible','continuous_video',
                  'brand_overlay','accumulative_graphics','same_narrative_product')) and
              bool(ending.get('evidence')), 'missing blurred live-action brand ending')
    dialogue=p.get('dialogue',[])
    if not p.get('story_override_evidence'):
        check(len(dialogue)==2 and all(x.get('speaker')=='santa' for x in dialogue),
              'only two Santa dialogue lines allowed')
        expected={'first_order':{'Just a little slice.','Just a little taste.'},
                  'extra_forks':{'Four more forks, please.'}}
        check({x.get('purpose') for x in dialogue}==set(expected) and
              all(x.get('text') in expected.get(x.get('purpose'),set()) for x in dialogue),
              'Santa template dialogue mismatch')
    for line in p.get('dialogue',[]):
        check(line.get('project_id')==project and line.get('origin') in ('project_written','user_supplied','template_adaptation'),
              'inherited/foreign dialogue')
        check(bool(line.get('speaker')) and bool(line.get('purpose')) and bool(line.get('text')) and
              line.get('text','') in prompt,'unmapped dialogue line')
        start,end=line.get('start'),line.get('end')
        check(isinstance(start,(int,float)) and isinstance(end,(int,float)) and 0<=start<end<=p.get('target_seconds',0),
              'invalid dialogue timing')
    validate_production_gate(p,byid,order,refs,prompt,check)
    return errors

def main():
    if len(sys.argv)!=2:
        print('Usage: python preflight.py packet.json'); return 2
    path=Path(sys.argv[1])
    try:
        p=json.loads(path.read_text(encoding='utf-8-sig'))
        if not isinstance(p,dict): raise ValueError('packet must be object')
        errors=validate(p,path.parent)
    except (OSError,ValueError,TypeError,AttributeError,KeyError,RecursionError) as e:
        errors=['Invalid packet: '+str(e)]
    print(json.dumps({'status':'blocked' if errors else 'structural_checks_passed',
                      'errors':errors,'visual_quality':'not_machine_verified',
                      'account_upload_ownership':'host_must_verify','generation_submitted':False},ensure_ascii=False,indent=2))
    return 2 if errors else 0

if __name__=='__main__': sys.exit(main())
