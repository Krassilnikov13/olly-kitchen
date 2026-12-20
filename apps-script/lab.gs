// Вызов из handleApi_ после проверки токена. Доступ к черновым фото только через сервер.
function ollyLabApi_(db,user,action,payload){
  if(!Core.canEdit(user))return {error:'forbidden',message:'Нет прав'};
  function run(){
    OllyLab.install();
    var ss=SpreadsheetApp.getActiveSpreadsheet(),sh=ss.getSheetByName(Core.SHEET_NAMES.lab);
    if(sh&&sh.getRange(1,1,1,5).getValues()[0].join('|')!==Core.TABLES.lab.join('|'))
      return {error:'schema',message:'Лист «Отработки» уже занят. Проверь заголовки.'};
    return OllyLab.handle(db,user,action,payload,{
      save:function(data,id){
        var props=PropertiesService.getScriptProperties(),fid=props.getProperty('OLLY_LAB_FOLDER');
        var folder=fid?DriveApp.getFolderById(fid):DriveApp.createFolder('Olly plus — фото отработок');
        if(!fid)props.setProperty('OLLY_LAB_FOLDER',folder.getId());
        var blob=Utilities.newBlob(Utilities.base64Decode(data.split(',')[1]),'image/jpeg',id+'_'+Utilities.getUuid()+'.jpg');
        return folder.createFile(blob).getId();
      },
      read:function(id){
        var file=DriveApp.getFileById(id),parents=file.getParents(),folder=PropertiesService.getScriptProperties().getProperty('OLLY_LAB_FOLDER');
        if(!parents.hasNext()||parents.next().getId()!==folder||file.getMimeType()!=='image/jpeg')throw Error('Фото недоступно');
        return 'data:image/jpeg;base64,'+Utilities.base64Encode(file.getBlob().getBytes());
      }
    });
  }
  return action==='labPhoto'?run():withLock_(run);
}
