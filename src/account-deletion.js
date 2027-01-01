import {bi,html} from './i18n.js';

const operations={status:'account_deletion_request_status',request:'request_account_deletion',cancel:'cancel_account_deletion_request'};

export async function deletionRequest(client,operation){
  if(!Object.hasOwn(operations,operation))throw new Error('Invalid operation');
  const {data,error}=await client.rpc(operations[operation]);
  if(error)throw error;
  if(!['none','pending','cancelled'].includes(data?.status))throw new Error('Invalid response');
  return data;
}

export function deletionRequestContent(status){
  if(status==='pending')return html`<p>${bi('Sua solicitação está aguardando análise. Você pode cancelá-la enquanto estiver pendente.','Your request is awaiting review. You can cancel it while it is pending.')}</p>`;
  return html`<p>${bi('A exclusão será analisada antes de ser executada. Seus lançamentos compartilhados podem precisar ser preservados para os demais membros. Se você fundou um espaço, será necessário resolver a titularidade.','Your request will be reviewed before deletion. Shared entries may need to be retained for other members. If you founded a space, ownership must be resolved.')}</p>
    <label class="deletion-confirm"><input type="checkbox" id="deletion-confirm"> ${bi('Entendo que estou solicitando a exclusão da minha conta.','I understand that I am requesting deletion of my account.')}</label>`;
}
