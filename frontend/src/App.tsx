import { useEffect, useState } from "react";
import { Bot, Clock, LogOut, Plus, Send, ShieldCheck, ShoppingBag, Sparkles, Trash2, User, Settings } from "lucide-react";
import { apiRequest } from "./api";
import AuthView from "./AuthView";
import ProfileView from "./ProfileView";

const api = import.meta.env.VITE_API_URL || "http://localhost:4000";
type Account = { id: string; email: string; name: string };
type Item = { id: string; cart_item_id: string; name: string; quantity: number; price: number; is_deliverable:boolean };
type FoodOption = { id: string; name: string; restaurant_name: string; price: number; rating: number; spice_level: number; veg_type: string; allergens: string[]; prep_minutes: number; eta_minutes: number; eta_is_approximate:boolean };
type RestaurantOption = { id: string; name: string; cuisine: string; rating: number; price_band: number; city: string; is_open: boolean; dish_count: number };
type ChatMessage = { role: "user" | "assistant"; text: string; options?: FoodOption[]; restaurants?: RestaurantOption[]; totalResults?: number; remainingResults?: number; hasMore?: boolean; resultType?: "restaurants" | "dishes"; cart?: any };
type Cart = { items: Item[]; subtotal: number; delivery_fee: number; total: number; estimated_delivery_time: number | null; estimated_delivery_time_approximate:boolean; is_deliverable:boolean };
type Profile = { user_id: string; name: string; email: string };
type LocationAvailability = {status:"available"|"unsupported_city"|"no_restaurants_nearby"|"location_unavailable";city:string;supported:boolean;available:boolean;nearbyRestaurantCount:number;radiusKm:number;source?:"address_coordinates"|"city_center"};
const emptyCart: Cart = { items: [], subtotal: 0, delivery_fee: 0, total: 0, estimated_delivery_time: null, estimated_delivery_time_approximate:false, is_deliverable:true };

export default function App() {
  const [user, setUser] = useState<Account | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [page, setPage] = useState<"chat" | "profile">("chat");
  const [conversationId, setConversationId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [cart, setCart] = useState<Cart>(emptyCart);
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState<LocationAvailability | null>(null);

  async function refresh() {
    const response = await apiRequest(api, "/api/cart");
    if (response.ok) setCart(await response.json());
  }

  async function refreshLocation() {
    const response = await apiRequest(api, "/api/location/availability");
    if (!response.ok) throw new Error("Could not check delivery availability.");
    setLocation(await response.json());
  }

  async function loadAuthenticatedUser(): Promise<boolean> {
    const response = await apiRequest(api, "/api/auth/session");
    if (!response.ok) {
      setUser(null);
      setCart(emptyCart);
      return false;
    }
    const data = await response.json();
    setUser(data.user);
    setConversationId(localStorage.getItem(`twiggy_conversation_${data.user.id}`) || "");
    setPage("chat");
    await refresh();
    try { await refreshLocation(); } catch { setLocation(null); }
    return true;
  }

  useEffect(() => {
    localStorage.removeItem("twiggy_token");
    loadAuthenticatedUser().catch(() => setUser(null)).finally(() => setAuthLoading(false));
  }, []);

  async function browseMenu(restaurantId: string) {
    const response = await apiRequest(api, "/api/agent/restaurant-menu", {
      method: "POST",
      body: JSON.stringify({ restaurant_id: restaurantId, conversation_id: conversationId || undefined })
    });
    const data = await response.json();
    if (data.conversation_id && user) {
      setConversationId(data.conversation_id);
      localStorage.setItem(`twiggy_conversation_${user.id}`, data.conversation_id);
    }
    if (response.ok) setMessages(current => [...current, { role: "assistant", text: data.reply || `Menu for ${data.restaurant}.`, options: data.options, restaurants: data.restaurants, totalResults: data.totalResults, remainingResults: data.remainingResults, hasMore: data.hasMore, resultType: data.resultType }]);
    else setMessages(current => [...current, { role: "assistant", text: data.error || "Could not retrieve that menu." }]);
  }

  async function send(text = input) {
    if (!text.trim() || !user) return;
    setMessages(current => [...current, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const response = await apiRequest(api, "/api/agent/message", {
        method: "POST",
        body: JSON.stringify({ message: text, conversation_id: conversationId || undefined, request_id: crypto.randomUUID() })
      });
      const data = await response.json();
      if (data.location_availability) setLocation(data.location_availability);
      if (data.conversation_id) {
        setConversationId(data.conversation_id);
        localStorage.setItem(`twiggy_conversation_${user.id}`, data.conversation_id);
      }
      setMessages(current => [...current, { role: "assistant", text: data.reply || data.error || "Sorry, I could not complete that.", options: data.options, restaurants: data.restaurants, totalResults: data.totalResults, remainingResults: data.remainingResults, hasMore: data.hasMore, resultType: data.resultType, cart: data.cart }]);
      if (data.preview) setPreview(data.preview);
      if (data.cart) setCart(data.cart);
      await refresh();
    } catch {
      setMessages(current => [...current, { role: "assistant", text: "I could not reach Genie. Please try again." }]);
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    const response = await apiRequest(api, "/api/agent/confirm", {
      method: "POST",
      body: JSON.stringify({ conversation_id: conversationId || undefined })
    });
    const data = await response.json();
    if (response.ok && data.order) {
      setPreview(null);
      setMessages(current => [...current, { role: "assistant", text: data.reply }]);
      await refresh();
    } else setMessages(current => [...current, { role: "assistant", text: data.reply || data.error || "Order could not be placed." }]);
  }

  async function addOption(dishId: string) {
    const response = await apiRequest(api, "/api/agent/add-option", {
      method: "POST",
      body: JSON.stringify({ dish_id: dishId, conversation_id: conversationId || undefined, request_id: crypto.randomUUID() })
    });
    const data = await response.json();
    if (data.conversation_id && user) {
      setConversationId(data.conversation_id);
      localStorage.setItem(`twiggy_conversation_${user.id}`, data.conversation_id);
    }
    if (response.ok) {
      setCart(data.cart);
      setMessages(current => [...current, { role: "assistant", text: `Added ${data.dish?.name || "the selected dish"} to your cart.` }]);
    } else setMessages(current => [...current, { role: "assistant", text: data.error || "Could not add that item." }]);
  }

  async function remove(itemId: string) {
    const response = await apiRequest(api, `/api/cart/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
    if (response.ok) setCart(await response.json());
    else await refresh();
  }

  async function changeQuantity(item: Item, quantity: number) {
    if (quantity < 1) return remove(item.cart_item_id);
    const response = await apiRequest(api, `/api/cart/items/${encodeURIComponent(item.cart_item_id)}`, {
      method: "PUT",
      body: JSON.stringify({ quantity, conversation_id: conversationId || undefined })
    });
    const data = await response.json();
    if (response.ok) setCart(data);
    else setMessages(current => [...current, { role: "assistant", text: data.error || "Could not update quantity." }]);
  }

  async function newChat() {
    try {
      const response = await apiRequest(api, "/api/agent/reset", { method: "POST", body: "{}" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start a new conversation.");
      setConversationId(data.conversation_id);
      if (user) localStorage.setItem(`twiggy_conversation_${user.id}`, data.conversation_id);
      setMessages([]);
      setPreview(null);
    } catch (reason) {
      setMessages(current => [...current, { role: "assistant", text: reason instanceof Error ? reason.message : "Could not start a new conversation." }]);
    }
  }

  async function logout() {
    const response = await apiRequest(api, "/api/auth/logout", { method: "POST", body: "{}" });
    if (!response.ok) {
      const data = await response.json();
      setMessages(current => [...current, { role: "assistant", text: data.error || "Could not securely end your session." }]);
      return;
    }
    setUser(null);
    setPage("chat");
    setMessages([]);
    setCart(emptyCart);
    setPreview(null);
    setConversationId("");
  }

  if (authLoading) return <main className="auth-page"><div className="auth-card">Checking your session...</div></main>;
  if (!user) return <AuthView api={api} onAuthenticated={loadAuthenticatedUser}/>;
  if (page === "profile") return <ProfileView api={api} onBack={() => { setPage("chat"); void refreshLocation().catch(() => setLocation(null)); }} onLogout={logout} onSaved={(profile: Profile) => { setUser({ id: profile.user_id, name: profile.name, email: profile.email }); void refreshLocation().catch(() => setLocation(null)); }}/>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Sparkles size={18}/></div><strong>Twiggy Genie</strong></div>
      <button className="new-chat" onClick={newChat}><Plus size={16}/> New chat</button>
      <div className="history"><span>Recent</span><button className={messages.length ? "" : "active"} onClick={() => setMessages([])}>Food planning</button></div>
      <div className="side-bottom">
        <div className="account-label"><User size={16}/><span>{user.name}</span></div>
        <button onClick={() => setPage("profile")}><User size={16}/> Profile</button>
        <button onClick={() => setPage("profile")}><Settings size={16}/> Settings</button>
        <button onClick={logout}><LogOut size={16}/> Log out</button>
      </div>
    </aside>
    <main className="chat">
      <header><div><p>Genie</p><span><i/> Online</span><span className={`location-indicator ${location?.available ? "available" : "unavailable"}`} title={location?.source === "city_center" ? "Approximate city-center location; update your profile with coordinates for a precise estimate." : undefined}>{location ? location.status === "available" ? `Delivery: ${location.city}${location.source === "city_center" ? " · approximate" : ""}` : location.status === "unsupported_city" ? `Unavailable in ${location.city || "your city"}` : location.status === "no_restaurants_nearby" ? "No nearby restaurants" : "Location unavailable" : "Checking delivery location..."}</span></div><div className="header-actions">
        <button className="account-action" onClick={() => setPage("profile")} aria-label="Profile"><User size={17}/><span>Profile</span></button>
        <button className="account-action" onClick={logout} aria-label="Log out"><LogOut size={17}/><span>Log out</span></button>
        <button className="cart-count" aria-label="Cart"><ShoppingBag size={18}/><b>{cart.items.reduce((count, item) => count + item.quantity, 0)}</b></button>
      </div></header>
      <section className="messages">
        {!messages.length && <div className="welcome"><div className="welcome-icon"><Bot size={28}/></div><h1>What can we get you?</h1><p>Find safe, delicious food and order without the guesswork.</p>
          <div className="suggestions">{["Find vegetarian dinner", "A spicy meal under ₹300", "Vegetarian food under ₹350", "Track my order"].map(suggestion => <button key={suggestion} onClick={() => send(suggestion)}>{suggestion}</button>)}</div>
        </div>}
        {messages.map((message, index) => <div key={index} className={`message ${message.role}`}><div className="avatar">{message.role === "assistant" ? <Bot size={17}/> : "U"}</div><div className="message-content"><div className="bubble">{message.text}</div>
          {message.restaurants?.length ? <div className="food-options restaurant-options">{message.restaurants.map(restaurant => <article className="food-card restaurant-card" key={restaurant.id}><div className="food-card-head"><strong>{restaurant.name}</strong><b>★ {restaurant.rating}</b></div><span>{restaurant.cuisine} · {restaurant.city}</span><div className="food-meta"><span>Price band {restaurant.price_band}/4</span><span>{restaurant.is_open ? "Open now" : "Closed"}</span><span>{restaurant.dish_count} suitable dishes</span></div><button onClick={() => browseMenu(restaurant.id)}>View menu</button></article>)}</div> : null}
          {message.options?.length ? <div className="food-options">{message.options.map(option => <article className="food-card" key={option.id}><div className="food-card-head"><strong>{option.name}</strong><b>₹{option.price}</b></div><span>{option.restaurant_name}</span><div className="food-meta"><span>★ {option.rating}</span><span>Spice {option.spice_level}/5</span><span>{option.veg_type}</span><span><Clock size={13}/> ETA {option.eta_minutes} min{option.eta_is_approximate ? " · approx." : ""}</span><span>Prep {option.prep_minutes} min</span><span>Allergens: {option.allergens.length ? option.allergens.join(", ") : "none listed"}</span></div><button onClick={() => addOption(option.id)}>Add to cart</button></article>)}</div> : null}
          {message.hasMore && <button className="show-more" onClick={() => send("Show more")}>Show more ({message.remainingResults ?? Math.max(0, (message.totalResults || 0) - ((message.restaurants || message.options || []).length))} remaining)</button>}
          {message.cart && <div className="bubble cart-reply">{message.cart.items.map((item: Item) => <div key={item.id}>{item.name} × {item.quantity} — ₹{item.price * item.quantity}</div>)}<div>Food subtotal ₹{message.cart.subtotal}</div><div>Delivery fee ₹{message.cart.delivery_fee}</div><strong>Final payable ₹{message.cart.total}</strong></div>}
        </div></div>)}
        {loading && <div className="message assistant"><div className="avatar"><Bot size={17}/></div><div className="bubble typing"><i/><i/><i/></div></div>}
        {preview && <div className="preview"><div><ShieldCheck size={18}/><strong>Order preview</strong></div><span>Food subtotal ₹{preview.subtotal} · Delivery fee ₹{preview.delivery_fee}</span><span>Budget applies to final payable amount{preview.budget_limit ? ` (limit ₹${preview.budget_limit})` : ""}.</span><span>Expires {new Date(preview.expiry_time).toLocaleTimeString()}</span><div className="preview-total"><b>Final payable ₹{preview.total}</b><button onClick={confirm}>Confirm Order</button></div></div>}
      </section>
      <form className="composer" onSubmit={event => { event.preventDefault(); void send(); }}><input value={input} onChange={event => setInput(event.target.value)} placeholder="Ask Genie for food..." aria-label="Message Genie"/><button disabled={loading}><Send size={18}/></button></form>
    </main>
    <aside className="cart-panel">
      <div className="cart-title"><h2>Your cart</h2><button aria-label="Clear cart" onClick={async () => { const response = await apiRequest(api, "/api/cart", { method: "DELETE" }); if (response.ok) setCart(await response.json()); }}><Trash2 size={16}/></button></div>
      {cart.items.length ? <><div className="cart-items">{cart.items.map(item => <div className="cart-item" key={item.cart_item_id}><div><b>{item.name}</b><span>Qty {item.quantity}</span>{item.is_deliverable===false&&<span className="delivery-warning">Not deliverable to this location</span>}</div><strong>₹{item.price * item.quantity}</strong><div className="qty-controls"><button onClick={() => changeQuantity(item, item.quantity - 1)} aria-label={`Decrease ${item.name}`}>−</button><button onClick={() => changeQuantity(item, item.quantity + 1)} aria-label={`Increase ${item.name}`}>+</button><button onClick={() => remove(item.cart_item_id)} aria-label={`Remove ${item.name}`}><Trash2 size={14}/></button></div></div>)}</div>
        <div className="totals"><div><span>Food subtotal</span><b>₹{cart.subtotal}</b></div><div><span>Delivery fee</span><b>₹{cart.delivery_fee}</b></div><div className="grand"><span>Final payable</span><b>₹{cart.total}</b></div>{cart.items.length>0&&!cart.is_deliverable&&<div className="delivery-warning">Some cart items are outside your delivery area and cannot be ordered.</div>}{cart.estimated_delivery_time && <div className="eta"><Clock size={14}/> ~{cart.estimated_delivery_time} min{cart.estimated_delivery_time_approximate ? " · approx." : ""}</div>}</div>
      </> : <div className="empty-cart"><ShoppingBag size={34}/><b>Your cart is empty</b><span>Add something delicious</span></div>}
    </aside>
  </div>;
}
