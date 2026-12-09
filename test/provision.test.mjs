import test from 'node:test';
import assert from 'node:assert/strict';
import { provision } from '../dist/provision.js';
import { MODEL } from '../dist/anki.js';
const fields=['Front','Back','Source','SourceRevision','OperationId'];
test('provision creates only the managed model and configured decks', async()=>{
 const calls=[];
 const anki={config:{allowed_decks:['Synthetic']},async api(name,args){calls.push([name,args]);return name==='modelNames'?[]:name==='modelFieldNames'?fields:undefined;}};
 await provision(anki);
 assert.deepEqual(calls.map(c=>c[0]),['modelNames','createModel','modelFieldNames','createDeck']);
 assert.equal(calls[1][1].modelName,MODEL);
 assert.deepEqual(calls[3][1],{deck:'Synthetic'});
});
test('provision refuses incompatible existing models without mutations',async()=>{
 const calls=[];
 const anki={config:{allowed_decks:['Synthetic']},async api(name){calls.push(name);return name==='modelNames'?[MODEL]:['Wrong'];}};
 await assert.rejects(provision(anki),/schema differs/);
 assert.deepEqual(calls,['modelNames','modelFieldNames']);
});
