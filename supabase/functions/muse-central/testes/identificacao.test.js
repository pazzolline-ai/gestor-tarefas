import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chaveTelefone,chaveNome,identificar} from '../identificacao.js';

const emp=(id,data)=>({id,data});
const base=[
  emp('a',{fantasia:'Padaria Trigo Bom',razao:'Trigo Bom Alimentos LTDA',responsavel:'Neide Prado',whatsapp:'(11) 98888-0001',grupoWa:'Trigo Bom 🥖 Contábil'}),
  emp('b',{fantasia:'Oficina Pistão',razao:'Pistão Reparos ME',responsavel:'Maria Souza',telefone:'11 3333-0002',grupoWa:'Oficina Pistão'}),
  emp('c',{fantasia:'Ateliê Flor',razao:'Maria Lima 00000000000',responsavel:'Maria Lima',telefone:'(11) 97777-0003'}),
  emp('i',{fantasia:'Bar Antigo',responsavel:'Otto Reis',whatsapp:'11 96666-0004',grupoWa:'Bar Antigo',inativa:true})];
const ver=(conversa,empresas=base,equipe=[])=>identificar({conversa,empresas,equipe});
const vazio={empresa_id:null,vinculo:null,pontos:0,candidatas:[],confirmada:false,tipo_contato:'cliente'};

test('1. formatos do mesmo número dão a mesma chave e ligam',()=>{
  for(const t of ['5511988880001','+55 (11) 98888-0001','011 98888-0001','11988880001','1188880001','551188880001','005511988880001','5511988880001@s.whatsapp.net','5511988880001:12@s.whatsapp.net']){
    assert.equal(chaveTelefone(t),'1188880001',t);
    assert.deepEqual(ver({telefone:t}),{...vazio,empresa_id:'a',vinculo:'telefone',pontos:95,confirmada:true},t);
  }
  assert.equal(ver({telefone:'11977770003'}).pontos,90);
  assert.equal(ver({telefone:'11977770003'}).confirmada,true);
});
test('2. telefone fixo é só sugestão, e não se confunde com celular de mesmo final',()=>{
  assert.deepEqual(ver({telefone:'551133330002'}),{...vazio,empresa_id:'b',vinculo:'telefone',pontos:75});
  const r=ver({telefone:'11933330002'});assert.equal(r.pontos,75);assert.equal(r.confirmada,false);
  assert.equal(ver({telefone:'1133330009'},[emp('z',{whatsapp:'11 3333-0009'})]).pontos,95);
});
test('3. DDD 55 com 10 ou 11 dígitos não perde o DDD',()=>{
  assert.equal(chaveTelefone('5599990005'),'5599990005');
  assert.equal(chaveTelefone('55999990005'),'5599990005');
  assert.equal(chaveTelefone('5555999990005'),'5599990005');
});
test('4. mesmo final em outro DDD não liga',()=>assert.deepEqual(ver({telefone:'21988880001'}),vazio));
test('5. sete empresas no mesmo telefone: ninguém é escolhido, todas são candidatas',()=>{
  const sete=Array.from({length:7},(_,i)=>emp('s'+i,{[i%2?'telefone':'whatsapp']:'11955550006'}));
  assert.deepEqual(ver({telefone:'11955550006'},sete),{...vazio,candidatas:sete.map(e=>e.id)});
});
test('6. acento, emoji, pontuação e LTDA não atrapalham',()=>{
  assert.equal(chaveNome('  Pão & Açúcar 🥖 S/A! '),'pao acucar s a');
  assert.deepEqual(ver({titulo:'trigo bom — CONTABIL',tipo:'grupo'}),{...vazio,empresa_id:'a',vinculo:'grupo',pontos:85,confirmada:true});
  assert.deepEqual(ver({titulo:'🌸 ATELIE FLOR ✨',tipo:'individual'}),{...vazio,empresa_id:'c',vinculo:'nome',pontos:70});
  assert.equal(ver({titulo:'Trigo Bom Alimentos',tipo:'individual'}).empresa_id,'a');
  assert.equal(ver({titulo:'Neide Prado',tipo:'individual'}).pontos,60);
});
test('7. nome de grupo repetido no cadastro não liga',()=>{
  const r=ver({titulo:'Clientes',tipo:'grupo'},[emp('x',{grupoWa:'Clientes'}),emp('y',{grupoWa:'clientes!'})]);
  assert.deepEqual(r,{...vazio,candidatas:['x','y']});
});
test('8. telefone de uma empresa e grupo de outra é conflito',()=>{
  assert.deepEqual(ver({telefone:'11988880001',titulo:'Oficina Pistão',tipo:'grupo'}),{...vazio,candidatas:['a','b']});
  assert.equal(ver({telefone:'1133330002',titulo:'Oficina Pistão',tipo:'grupo'}).confirmada,true,'grupo certo reforça o fixo');
});
test('8b. telefone repetido não anula o grupo único',()=>{
  const dup=[...base,emp('x',{whatsapp:'11977770009'}),emp('y',{whatsapp:'11977770009',grupoWa:'Grupo Unico'})];
  assert.deepEqual(ver({telefone:'11977770009',titulo:'Grupo Unico',tipo:'grupo'},dup),{...vazio,empresa_id:'y',vinculo:'grupo',pontos:85,confirmada:true,candidatas:['x']});
  assert.deepEqual(ver({telefone:'11977770009',titulo:'Oficina Pistão',tipo:'grupo'},dup),{...vazio,empresa_id:'b',vinculo:'grupo',pontos:85,candidatas:['x','y']},'grupo de outra empresa: só sugestão');
});
test('9. "Maria" só traz candidatas',()=>assert.deepEqual(ver({titulo:'Maria',tipo:'individual'}),{...vazio,pontos:40,candidatas:['b','c']}));
test('10. inativa é sugestão, nunca confirmada',()=>{
  assert.deepEqual(ver({telefone:'11966660004'}),{...vazio,empresa_id:'i',vinculo:'telefone',pontos:95});
  assert.equal(ver({titulo:'Bar Antigo',tipo:'grupo'}).confirmada,false);
  const r=ver({telefone:'11966660004'},[...base,emp('n',{whatsapp:'11966660004'})]);
  assert.deepEqual(r,{...vazio,empresa_id:'n',vinculo:'telefone',pontos:95,candidatas:['i']});
});
test('11. título: número vira telefone; sem número segue pelo nome',()=>{
  assert.equal(ver({titulo:'\u202a+55 11 98888‑0001\u202c',tipo:'individual'}).empresa_id,'a');
  assert.deepEqual(ver({titulo:'Turma do Futebol',tipo:'grupo'}),vazio);
  assert.equal(ver({titulo:'Oficina Pistão',tipo:'individual'}).vinculo,'nome','individual não vale como grupo');
});
test('12. @lid e @g.us não são telefone',()=>{
  for(const t of ['11988880001@lid','5511988880001@g.us']){assert.equal(chaveTelefone(t),'');assert.deepEqual(ver({telefone:t}),vazio)}
});
test('13. vazio não quebra nem casa com cadastro em branco',()=>{
  assert.deepEqual(identificar(),vazio);
  assert.deepEqual(ver({titulo:'🥖',telefone:'',tipo:'grupo'},[emp('v',{}),emp('w',{whatsapp:'',grupoWa:'',fantasia:null}),{id:'q'}]),vazio);
  for(const t of [null,'','123','11','988880001'])assert.equal(chaveTelefone(t),'');
});
test('equipe: número ou nome nunca vira cliente',()=>{
  const time=[{id:'p',data:{nome:'Lucas',whatsapp:'11 98888-0001'}},{nome:'Neide Prado'}];
  const r={...vazio,tipo_contato:'equipe'};
  assert.deepEqual(ver({telefone:'5511988880001'},base,time),r);
  assert.deepEqual(ver({titulo:'neide prado',tipo:'individual'},base,time),r);
});
test('campo com dois números e cadastro de 2.000 empresas',()=>{
  const muitas=Array.from({length:2000},(_,i)=>emp('m'+i,{fantasia:'Loja '+i,whatsapp:'119'+String(70000000+i)}));
  muitas.push(emp('d',{telefone:'(11) 3333-1000 / (11) 94444-1000'}));
  assert.equal(ver({telefone:'11944441000'},muitas).empresa_id,'d');
  assert.equal(ver({telefone:'11970001999'},muitas).empresa_id,'m1999');
});
