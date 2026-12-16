import { ConsultaService, filtrosTransaccionSchema } from '@poseidon/core';
import { paginado, query } from '../api/shared/controller.js';
import type { Route } from '../api/shared/handler.js';

export const routes: Route[] = [
  {
    method: 'GET',
    path: '/v1/rndc/transacciones',
    rol: 'admin',
    handle: async (c) => paginado(await new ConsultaService(c.repos).transacciones(query(c, filtrosTransaccionSchema))),
  },
];
