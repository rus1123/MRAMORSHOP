(() => {
  const $ = (id) => document.getElementById(id);
  const grid = $("catalogGrid");
  if (!grid) return;
  const configReady = window.MRAMOR_SUPABASE_URL && window.MRAMOR_SUPABASE_ANON_KEY &&
    !window.MRAMOR_SUPABASE_URL.includes("ВСТАВЬ") && !window.MRAMOR_SUPABASE_ANON_KEY.includes("ВСТАВЬ");
  let client = null, products = [], isAdmin = false, cart = JSON.parse(localStorage.getItem("mramor-cart") || "[]"), orderPoll = null;
  const money = (v) => new Intl.NumberFormat("ru-RU", {maximumFractionDigits:2}).format(Number(v)) + " ₽";
  const safe = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function render() {
    const q = ($("catalogSearch").value || "").trim().toLowerCase();
    const category = $("catalogCategory").value;
    const list = products.filter(p => (!category || p.category === category) &&
      [p.name,p.category,p.description].join(" ").toLowerCase().includes(q));
    grid.innerHTML = list.length ? list.map(p => `<article class="product-card" data-product-id="${safe(p.id)}" tabindex="0" role="button" aria-label="Подробнее: ${safe(p.name)}">
      ${p.image_url ? `<div class="product-media"><img src="${safe(p.image_url)}" alt="${safe(p.name)}" loading="lazy"></div>` : '<div class="product-media product-media-empty"><span>MRAMORSHOP</span></div>'}
      <div class="product-body"><div class="product-category">${safe(p.category)}</div><h3>${safe(p.name)}</h3>
      <div class="product-price">${money(p.price)}</div></div></article>`).join("") :
      '<div class="catalog-empty">Пока нет опубликованных товаров.</div>';
    const cats = [...new Set(products.map(p=>p.category).filter(Boolean))].sort();
    const select = $("catalogCategory"), old = select.value;
    select.innerHTML = '<option value="">Все категории</option>' + cats.map(c=>`<option value="${safe(c)}">${safe(c)}</option>`).join("");
    select.value = cats.includes(old) ? old : "";
  }
  function saveCart(){localStorage.setItem("mramor-cart",JSON.stringify(cart));renderCartButton();}
  function renderCartButton(){
    let b=$("cartOpen");
    if(!b){b=document.createElement("button");b.id="cartOpen";b.className="cart-fab";b.type="button";b.addEventListener("click",openCart);document.body.appendChild(b);}
    const count=cart.reduce((n,x)=>n+x.quantity,0),sum=cart.reduce((n,x)=>n+x.price*x.quantity,0);
    b.textContent="ПРЕДЗАКАЗ · "+count+" · "+money(sum);b.hidden=count===0;
  }
  function addToCart(p,quantity=1){
    const old=cart.find(x=>x.id===p.id);
    if(old)old.quantity=Math.min(99,old.quantity+quantity);
    else cart.push({id:p.id,name:p.name,price:Number(p.price),image_url:p.image_url||"",quantity});
    saveCart();closeProduct();openCart();
  }
  function ensureCartModal(){
    let modal=$("cartModal");if(modal)return modal;
    modal=document.createElement("div");modal.id="cartModal";modal.className="order-modal";modal.hidden=true;
    modal.innerHTML='<div class="order-backdrop" data-cart-close></div><section class="order-box" role="dialog" aria-modal="true" aria-labelledby="cartTitle"><button class="order-close" type="button" data-cart-close>×</button><h2 id="cartTitle">Ваш предзаказ</h2><div id="cartItems"></div><div class="order-total" id="cartTotal"></div><div class="order-actions"><button type="button" class="btn" data-cart-close>ПРОДОЛЖИТЬ ВЫБОР</button><button type="button" class="btn primary" id="checkoutStart">ОФОРМИТЬ ПРЕДЗАКАЗ</button></div></section>';
    document.body.appendChild(modal);
    modal.addEventListener("click",e=>{if(e.target.closest("[data-cart-close]"))modal.hidden=true;});
    modal.querySelector("#checkoutStart").addEventListener("click",openCheckout);
    return modal;
  }
  function openCart(){
    const modal=ensureCartModal(),host=$("cartItems");
    host.innerHTML=cart.length?cart.map(x=>'<div class="cart-row"><div><b>'+safe(x.name)+'</b><small>'+money(x.price)+' за шт.</small></div><div class="cart-qty"><button data-qty="-1" data-id="'+safe(x.id)+'">−</button><span>'+x.quantity+'</span><button data-qty="1" data-id="'+safe(x.id)+'">+</button><button data-remove="'+safe(x.id)+'" aria-label="Убрать">×</button></div></div>').join(""):'<p>Корзина пока пуста.</p>';
    $("cartTotal").textContent="Итого: "+money(cart.reduce((n,x)=>n+x.price*x.quantity,0));
    host.querySelectorAll("[data-qty]").forEach(b=>b.addEventListener("click",()=>{const x=cart.find(i=>i.id===b.dataset.id);if(x)x.quantity+=Number(b.dataset.qty);cart=cart.filter(i=>i.quantity>0);saveCart();openCart();}));
    host.querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",()=>{cart=cart.filter(i=>i.id!==b.dataset.remove);saveCart();openCart();}));
    modal.hidden=false;
  }
  function openCheckout(){
    if(!cart.length)return;
    const modal=ensureCheckoutModal();$("cartModal").hidden=true;modal.hidden=false;
  }
  function ensureCheckoutModal(){
    let modal=$("checkoutModal");if(modal)return modal;
    modal=document.createElement("div");modal.id="checkoutModal";modal.className="order-modal";modal.hidden=true;
    modal.innerHTML='<div class="order-backdrop" data-checkout-close></div><section class="order-box" role="dialog" aria-modal="true" aria-labelledby="checkoutTitle"><button class="order-close" type="button" data-checkout-close>×</button><h2 id="checkoutTitle">Оформление предзаказа</h2><form id="preorderForm" class="preorder-form"><label>Имя<input name="customer_name" maxlength="100" required placeholder="Как к вам обращаться"></label><label>Телефон<input name="phone" type="tel" maxlength="40" required placeholder="+7 999 123-45-67"></label><div class="form-label">Получение</div><div class="choice-row"><label><input type="radio" name="fulfillment" value="delivery" checked> Доставка</label><label><input type="radio" name="fulfillment" value="pickup"> Самовывоз</label></div><label id="addressField">Адрес доставки<textarea name="address" maxlength="500" required placeholder="Улица, дом, квартира, подъезд"></textarea></label><div class="form-label">Желаемое время</div><div class="choice-row"><label><input type="radio" name="time_type" value="asap" checked> Как можно скорее</label><label><input type="radio" name="time_type" value="specific"> Указать время</label></div><label id="timeField" hidden>Желаемое время<input name="desired_time" type="datetime-local"></label><label>Комментарий <small>(необязательно)</small><textarea name="comment" maxlength="1000" placeholder="Что нам нужно знать о заказе?"></textarea></label><div class="checkout-summary" id="checkoutSummary"></div><button class="btn primary" type="submit">ОТПРАВИТЬ ПРЕДЗАКАЗ</button><p class="admin-message" id="checkoutMessage" role="status"></p></form></section>';
    document.body.appendChild(modal);
    modal.addEventListener("click",e=>{if(e.target.closest("[data-checkout-close]"))modal.hidden=true;});
    const form=modal.querySelector("#preorderForm");
    form.querySelectorAll('[name="fulfillment"]').forEach(r=>r.addEventListener("change",()=>{const delivery=form.fulfillment.value==="delivery";$("addressField").hidden=!delivery;form.address.required=delivery;}));
    form.querySelectorAll('[name="time_type"]').forEach(r=>r.addEventListener("change",()=>{$("timeField").hidden=form.time_type.value!=="specific";}));
    form.addEventListener("submit",submitPreorder);
    return modal;
  }
  async function submitPreorder(e){
    e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),data=new FormData(form);
    if(!client||!configReady){$("checkoutMessage").textContent="Сервис предзаказов временно недоступен.";return;}
    const items=cart.map(x=>({product_id:x.id,name:x.name,unit_price:x.price,quantity:x.quantity,line_total:x.price*x.quantity}));
    const total=items.reduce((n,x)=>n+x.line_total,0);
    const fulfillment=data.get("fulfillment"),timeType=data.get("time_type");
    const payload={customer_name:String(data.get("customer_name")).trim(),phone:String(data.get("phone")).trim(),fulfillment,address:fulfillment==="delivery"?String(data.get("address")).trim():"",time_type:timeType,desired_time:timeType==="specific"?data.get("desired_time")||null:null,comment:String(data.get("comment")||"").trim(),items,total,status:"new"};
    if(!payload.customer_name||!payload.phone||!items.length){$("checkoutMessage").textContent="Заполните обязательные поля.";return;}
    button.disabled=true;button.textContent="ОТПРАВЛЯЕМ...";
    try{
      const {error}=await client.from("preorders").insert(payload);
      if(error)throw error;
      cart=[];saveCart();form.reset();$("checkoutModal").hidden=true;
      alert("Предзаказ отправлен! Менеджер свяжется с вами для подтверждения.");
      if(isAdmin)await loadPreorders();
    }catch(error){console.error("Preorder submit:",error);$("checkoutMessage").textContent="Не удалось отправить заявку. "+(error.message||"Попробуйте позже.");}
    finally{button.disabled=false;button.textContent="ОТПРАВИТЬ ПРЕДЗАКАЗ";}
  }
  async function loadPreorders(){
    if(!isAdmin)return;
    const host=$("adminPreorders");if(!host)return;
    const {data,error}=await client.from("preorders").select("*").order("created_at",{ascending:false}).limit(100);
    if(error){host.textContent="Не удалось загрузить предзаказы. Выполните обновлённый SQL в Supabase.";return;}
    const fresh=(data||[]).filter(x=>x.status==="new").length;
    const open=$("adminOpen");if(open)open.textContent="АДМИН-ПАНЕЛЬ"+(fresh?" · НОВЫЕ: "+fresh:"");
    host.innerHTML=(data||[]).map(o=>'<article class="preorder-admin-card"><div class="preorder-admin-head"><b>'+safe(o.customer_name)+'</b><span>'+new Date(o.created_at).toLocaleString("ru-RU")+'</span></div><p>'+safe(o.phone)+' · '+(o.fulfillment==="delivery"?"Доставка: "+safe(o.address):"Самовывоз")+'</p><p>'+safe((o.items||[]).map(i=>i.name+" × "+i.quantity).join(", "))+'</p><p><b>'+money(o.total)+'</b> · '+safe(o.comment||"Без комментария")+'</p><label>Статус<select data-order-status="'+safe(o.id)+'"><option value="new">Новый</option><option value="processing">В обработке</option><option value="confirmed">Подтверждён</option><option value="cancelled">Отменён</option></select></label></article>').join("")||"Предзаказов пока нет.";
    host.querySelectorAll("[data-order-status]").forEach(sel=>{const o=data.find(x=>x.id===sel.dataset.orderStatus);sel.value=o.status;sel.addEventListener("change",async()=>{const {error}=await client.from("preorders").update({status:sel.value}).eq("id",sel.dataset.orderStatus);if(error){message("Не удалось обновить статус: "+error.message);return;}await loadPreorders();});});
  }
  function openProduct(p) {
    let modal = $("productDetailModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "productDetailModal";
      modal.className = "product-detail-modal";
      modal.hidden = true;
      modal.innerHTML = '<div class="product-detail-backdrop" data-detail-close></div><div class="product-detail-box" role="dialog" aria-modal="true" aria-labelledby="productDetailTitle"><button class="product-detail-close" type="button" aria-label="Закрыть" data-detail-close>×</button><div class="product-detail-image-wrap" id="productDetailImageWrap"></div><div class="product-detail-content"><div class="product-category" id="productDetailCategory"></div><h2 id="productDetailTitle"></h2><p id="productDetailDescription"></p><div class="product-price" id="productDetailPrice"></div><button class="btn primary" id="productAddToCart" type="button">ДОБАВИТЬ В ПРЕДЗАКАЗ</button></div></div>';
      document.body.appendChild(modal);
      modal.addEventListener("click", e => { if (e.target.closest("[data-detail-close]")) closeProduct(); });
      document.addEventListener("keydown", e => { if (e.key === "Escape") closeProduct(); });
    }
    const imageWrap = $("productDetailImageWrap");
    imageWrap.innerHTML = "";
    if (p.image_url) {
      const img = document.createElement("img");
      img.src = p.image_url; img.alt = p.name; img.loading = "eager";
      imageWrap.appendChild(img);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "product-detail-placeholder";
      placeholder.textContent = "MRAMORSHOP";
      imageWrap.appendChild(placeholder);
    }
    $("productDetailCategory").textContent = p.category || "";
    $("productDetailTitle").textContent = p.name || "";
    $("productDetailDescription").textContent = p.description || "Описание пока не добавлено.";
    $("productDetailPrice").textContent = money(p.price);
    $("productAddToCart").onclick=()=>addToCart(p);
    modal.hidden = false;
    document.body.classList.add("product-detail-open");
    modal.querySelector(".product-detail-close").focus();
  }
  function closeProduct() {
    const modal = $("productDetailModal");
    if (modal) modal.hidden = true;
    document.body.classList.remove("product-detail-open");
  }
  grid.addEventListener("click", e => {
    const card = e.target.closest("[data-product-id]");
    if (card) { const p = products.find(x => String(x.id) === card.dataset.productId); if (p) openProduct(p); }
  });
  grid.addEventListener("keydown", e => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-product-id]")) {
      e.preventDefault(); const p = products.find(x => String(x.id) === e.target.dataset.productId); if (p) openProduct(p);
    }
  });
  async function load() {
    if (!configReady || !window.supabase) {
      grid.innerHTML = '<div class="catalog-empty">Каталог подготовлен. Для подключения общей базы данных нужно создать проект Supabase и добавить его URL и публичный ключ в файл <b>supabase-config.js</b>. Инструкция находится в README.</div>';
      return;
    }
    client = window.supabase.createClient(window.MRAMOR_SUPABASE_URL, window.MRAMOR_SUPABASE_ANON_KEY);
    function showPasswordReset() {
      $("adminPanel").hidden = false;
      $("adminLogin").hidden = true;
      $("productEditor").hidden = true;
      let reset = $("passwordResetForm");
      if (!reset) {
        reset = document.createElement("form");
        reset.id = "passwordResetForm";
        reset.className = "admin-form";
        reset.innerHTML = '<h3>Установка нового пароля</h3><label>Новый пароль<input id="newAdminPassword" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn primary" type="submit">СОХРАНИТЬ НОВЫЙ ПАРОЛЬ</button>';
        $("adminPanel").appendChild(reset);
        reset.addEventListener("submit", async (e) => {
          e.preventDefault();
          const password = $("newAdminPassword").value;
          const {error} = await client.auth.updateUser({password});
          if (error) { message("Не удалось изменить пароль: " + error.message); return; }
          reset.remove();
          await client.auth.signOut();
          $("adminLogin").hidden = false;
          message("Пароль изменён. Теперь войдите с новым паролем.");
          history.replaceState(null, document.title, location.pathname + location.search);
        });
      }
      message("Введите новый пароль и сохраните его.");
      $("adminPanel").scrollIntoView({behavior:"smooth",block:"start"});
    }
    client.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") showPasswordReset();
    });
    const recoveryInUrl = /type=recovery/.test(location.hash) ||
      new URLSearchParams(location.search).get("type") === "recovery";
    if (recoveryInUrl) {
      const {data:recoverySession} = await client.auth.getSession();
      if (recoverySession && recoverySession.session) showPasswordReset();
    }
    // Загружаем тексты отдельно от каталога: ошибка таблицы products
    // не должна мешать показу сохранённого содержимого страницы.
    await loadPublicContent();
    const {data,error} = await client.from("products").select("*").eq("is_published",true).order("created_at",{ascending:false});
    if (error) { grid.textContent = "Не удалось загрузить каталог. Проверьте настройки базы данных."; console.error(error); return; }
    products = data || []; render();
  }
  $("catalogSearch").addEventListener("input",render);
  $("catalogCategory").addEventListener("change",render);
  $("adminOpen").addEventListener("click",()=>{$("adminPanel").hidden=false;$("adminPanel").scrollIntoView({behavior:"smooth",block:"start"});});
  $("adminClose").addEventListener("click",()=>{$("adminPanel").hidden=true;});
  function message(t){const loginMessage=$("adminMessage"),productMessage=$("productMessage");if(loginMessage)loginMessage.textContent=t;if(productMessage)productMessage.textContent=t;}
  $("adminLogin").addEventListener("submit",async e=>{
    e.preventDefault();
    if(!client){message("Сначала подключите Supabase.");return;}
    const {error}=await client.auth.signInWithPassword({email:$("adminEmail").value,password:$("adminPassword").value});
    if(error){message("Ошибка входа: "+error.message);console.error("Supabase sign-in error:",error);return;}
    const {data:session}=await client.auth.getSession();
    const {data:admin,error:adminError}=await client.rpc("is_mramor_admin");
    if(adminError || admin !== true){
      const details = adminError ? adminError.message : "Функция проверки вернула false";
      const email = session.session?.user?.email || "неизвестный email";
      await client.auth.signOut();
      message("Нет прав администратора для " + email + ": " + details);
      console.error("Admin check failed:", adminError || admin);
      return;
    }
    isAdmin=true;$("adminLogin").hidden=true;$("productEditor").hidden=false;message("Вход выполнен.");await loadAdmin();await loadContentEditor();await loadPreorders();if(orderPoll)clearInterval(orderPoll);orderPoll=setInterval(loadPreorders,30000);
  });
  let siteContentRows=[];
  async function loadPublicContent(){
    try {
      const {data,error}=await client.from("site_content").select("key,label,value,sort_order,is_custom").order("sort_order");
      if(error){console.warn("site_content:",error.message);return;}
      siteContentRows=data||[];const values=new Map(siteContentRows.map(r=>[r.key,r.value]));
      document.querySelectorAll("[data-copy]").forEach(el=>{if(values.has(el.dataset.copy))el.textContent=values.get(el.dataset.copy);});
      const host=$("customTextBlocks");if(host){host.innerHTML="";siteContentRows.filter(r=>r.is_custom).forEach(r=>{const sec=document.createElement("section");sec.className="custom-text-block";const title=document.createElement("h2");title.textContent=r.label;const body=document.createElement("p");body.className="copy";body.textContent=r.value;sec.append(title,body);host.append(sec);});}
    } catch(error) {
      console.warn("Не удалось загрузить тексты сайта из Supabase:",error);
    } finally {
      // Показываем надписи только после завершения запроса, чтобы старый текст не мигал.
      document.documentElement.classList.remove("content-loading");
    }
  }
  async function loadContentEditor(){
    const {data,error}=await client.from("site_content").select("key,label,value,sort_order,is_custom").order("sort_order");
    const host=$("siteContentEditor");if(error){host.textContent="Сначала выполните SQL для таблицы site_content в Supabase.";return;}
    siteContentRows=data||[];host.innerHTML="";
    siteContentRows.forEach(r=>{const box=document.createElement("div");box.className="content-edit-row";box.dataset.key=r.key;
      const label=document.createElement("label");label.textContent=r.is_custom?"Название блока":"Надпись: "+r.label;
      const name=document.createElement("input");name.value=r.label;name.maxLength=100;name.dataset.field="label";
      const val=document.createElement("textarea");val.rows=3;val.maxLength=2000;val.value=r.value;val.dataset.field="value";
      box.append(label,name,val);
      if(r.is_custom){const del=document.createElement("button");del.type="button";del.className="btn";del.textContent="УДАЛИТЬ БЛОК";del.addEventListener("click",async()=>{if(!confirm("Удалить блок?"))return;const x=await client.from("site_content").delete().eq("key",r.key);if(x.error){message(x.error.message);return;}await loadContentEditor();await loadPublicContent();});box.append(del);}
      host.append(box);
    });
  }
  $("addTextBlock").addEventListener("click",async()=>{if(!isAdmin)return;const {error}=await client.from("site_content").insert({key:"custom-"+crypto.randomUUID(),label:"Новый текстовый блок",value:"Введите текст здесь.",sort_order:100,is_custom:true});if(error){message(error.message);return;}await loadContentEditor();});
  $("saveSiteContent").addEventListener("click",async()=>{if(!isAdmin)return;const rows=[...$("siteContentEditor").querySelectorAll(".content-edit-row")].map((el,i)=>({key:el.dataset.key,label:el.querySelector('[data-field="label"]').value.trim()||"Текстовый блок",value:el.querySelector('[data-field="value"]').value.trim(),sort_order:i,is_custom:siteContentRows.find(r=>r.key===el.dataset.key)?.is_custom||false}));const {error}=await client.from("site_content").upsert(rows,{onConflict:"key"});if(error){message(error.message);return;}message("Тексты сохранены.");await loadContentEditor();await loadPublicContent();});
  async function loadAdmin(){
    const {data,error}=await client.from("products").select("*").order("created_at",{ascending:false});
    if(error){message("Ошибка чтения списка товаров: "+error.message);console.error("Admin products read failed:",error);return;}
    $("adminProducts").innerHTML=(data||[]).map(p=>`<div class="admin-product-row"><span>${safe(p.name)} · ${money(p.price)}</span><span><button data-edit="${p.id}">Изменить</button> <button data-delete="${p.id}">Удалить</button></span></div>`).join("") || "Товаров пока нет.";
    $("adminProducts").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>{const p=data.find(x=>x.id===b.dataset.edit);$("productId").value=p.id;$("productName").value=p.name;$("productCategory").value=p.category;$("productPrice").value=p.price;$("productDescription").value=p.description||"";}));
    $("adminProducts").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Удалить товар?"))return;const {error}=await client.from("products").delete().eq("id",b.dataset.delete);if(error)message("Не удалось удалить товар.");else{message("Товар удалён.");await refresh();await loadAdmin();}}));
  }
  async function refresh(){const {data,error}=await client.from("products").select("*").eq("is_published",true).order("created_at",{ascending:false});if(!error){products=data||[];render();}}
  $("productForm").addEventListener("submit",async e=>{
    e.preventDefault();
    if(!isAdmin){message("Сначала войдите в панель администратора.");return;}
    const form=e.currentTarget,saveButton=form.querySelector('button[type="submit"]');
    if(!form.reportValidity())return;
    saveButton.disabled=true;saveButton.textContent="СОХРАНЕНИЕ...";
    message("Сохраняем товар...");
    try{
      const id=$("productId").value,file=$("productImage").files[0];let image_url=null;
      if(file){
        if(!file.type.startsWith("image/")||file.size>5*1024*1024){message("Выберите изображение до 5 МБ.");return;}
        const path=crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        const {error:uploadError}=await client.storage.from("product-images").upload(path,file,{upsert:false});
        if(uploadError)throw new Error("Ошибка загрузки фотографии: "+uploadError.message);
        const {data:urlData}=client.storage.from("product-images").getPublicUrl(path);image_url=urlData.publicUrl;
      }
      const row={name:$("productName").value.trim(),category:$("productCategory").value.trim(),price:Number($("productPrice").value),description:$("productDescription").value.trim(),is_published:true};
      if(image_url)row.image_url=image_url;
      const result=id?await client.from("products").update(row).eq("id",id):await client.from("products").insert(row);
      if(result.error)throw new Error("Ошибка сохранения товара: "+result.error.message);
      form.reset();$("productId").value="";message("Товар успешно опубликован.");
      await refresh();await loadAdmin();
    }catch(error){
      console.error("Product save failed:",error);
      message(error.message||"Не удалось сохранить товар. Проверьте подключение и настройки Supabase.");
    }finally{
      saveButton.disabled=false;saveButton.textContent="СОХРАНИТЬ ТОВАР";
    }
  });
  $("productReset").addEventListener("click",()=>{$("productForm").reset();$("productId").value="";});
  $("adminLogout").addEventListener("click",async()=>{await client.auth.signOut();isAdmin=false;if(orderPoll)clearInterval(orderPoll);$("productEditor").hidden=true;$("adminLogin").hidden=false;const open=$("adminOpen");if(open)open.textContent="АДМИН-ПАНЕЛЬ";message("Вы вышли из панели.");});
  load();
})();