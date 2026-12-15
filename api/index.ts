import type { Request,Response } from 'express';
import { createApp } from '../server.ts';

const application=createApp(true);
export default async function handler(req:Request,res:Response){
  const app=await application;
  return app(req,res);
}
