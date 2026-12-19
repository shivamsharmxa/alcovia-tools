import express from 'express';
import { toolListHandler } from './routes/toolList';
import { toolDispatchHandler } from './routes/toolDispatch';
import { resetHandler } from './routes/reset';

export const app = express();
app.use(express.json());

app.get('/tools', toolListHandler);
app.post('/tools/:tool_name', toolDispatchHandler);
app.post('/reset', resetHandler);
