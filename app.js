import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// 1. Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyAtk5zuiZaXN7W6v3Xf6LjFEygW2qVQc1s",
  authDomain: "student-feedback-portal-c7651.firebaseapp.com",
  projectId: "student-feedback-portal-c7651",
  storageBucket: "student-feedback-portal-c7651.firebasestorage.app",
  messagingSenderId: "702430134927",
  appId: "1:702430134927:web:01b0f9bf231a6e4d1ca6fa"
};

// 2. Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// 3. HTML elements
const authSection = document.getElementById("authSection");
const dashboard = document.getElementById("dashboard");

const loginTab = document.getElementById("loginTab");
const signupTab = document.getElementById("signupTab");

const authForm = document.getElementById("authForm");
const authName = document.getElementById("authName");
const nameLabel = document.getElementById("nameLabel");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authSubmit = document.getElementById("authSubmit");
const authMessage = document.getElementById("authMessage");

const logoutBtn = document.getElementById("logoutBtn");
const welcomeTitle = document.getElementById("welcomeTitle");
const userEmail = document.getElementById("userEmail");

const studentPanel = document.getElementById("studentPanel");
const myFeedbackPanel = document.getElementById("myFeedbackPanel");
const adminPanel = document.getElementById("adminPanel");

const feedbackForm = document.getElementById("feedbackForm");
const feedbackId = document.getElementById("feedbackId");
const teacher = document.getElementById("teacher");
const course = document.getElementById("course");
const rating = document.getElementById("rating");
const feedbackMessage = document.getElementById("feedbackMessage");
const feedbackSubmit = document.getElementById("feedbackSubmit");
const cancelEdit = document.getElementById("cancelEdit");
const feedbackStatus = document.getElementById("feedbackStatus");

const myFeedbackList = document.getElementById("myFeedbackList");
const adminFeedbackList = document.getElementById("adminFeedbackList");

// 4. Login and signup mode
let authMode = "login";
let currentUser = null;
let currentRole = "student";

function setAuthMode(mode) {
  authMode = mode;

  const isSignup = mode === "signup";

  authName.hidden = !isSignup;
  nameLabel.hidden = !isSignup;

  authName.required = isSignup;
  authSubmit.textContent = isSignup ? "Create Account" : "Login";

  loginTab.classList.toggle("active", !isSignup);
  signupTab.classList.toggle("active", isSignup);

  authMessage.textContent = "";
}

loginTab.addEventListener("click", () => setAuthMode("login"));
signupTab.addEventListener("click", () => setAuthMode("signup"));

// 5. Signup and login
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  authMessage.textContent = "Please wait...";

  const email = authEmail.value.trim();
  const password = authPassword.value;

  try {
    if (authMode === "signup") {
      const name = authName.value.trim();

      if (!name) {
        throw new Error("Please enter your full name.");
      }

      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      await setDoc(doc(db, "users", result.user.uid), {
        name: name,
        email: email,
        role: "student",
        createdAt: serverTimestamp()
      });

      authMessage.textContent = "Account created successfully!";
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      authMessage.textContent = "Login successful!";
    }
  } catch (error) {
    authMessage.textContent = error.message;
  }
});

// 6. Logout
logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  resetFeedbackForm();
});

// 7. Authentication state
onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  if (!user) {
    authSection.hidden = false;
    dashboard.hidden = true;
    return;
  }

  try {
    const userRef = doc(db, "users", user.uid);
    const userSnapshot = await getDoc(userRef);

    if (!userSnapshot.exists()) {
      throw new Error("User profile not found.");
    }

    const profile = userSnapshot.data();

    currentRole = profile.role || "student";

    authSection.hidden = true;
    dashboard.hidden = false;

    welcomeTitle.textContent =
      currentRole === "admin" ? "Admin Dashboard" : "Student Dashboard";

    userEmail.textContent = user.email;

    if (currentRole === "admin") {
      studentPanel.hidden = true;
      myFeedbackPanel.hidden = true;
      adminPanel.hidden = false;
      await loadAllFeedback();
    } else {
      studentPanel.hidden = false;
      myFeedbackPanel.hidden = false;
      adminPanel.hidden = true;
      await loadMyFeedback();
    }
  } catch (error) {
    alert(error.message);
    await signOut(auth);
  }
});

// 8. Submit or update feedback
feedbackForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser || currentRole !== "student") return;

  feedbackStatus.textContent = "Saving feedback...";

  const data = {
    studentId: currentUser.uid,
    studentEmail: currentUser.email,
    teacher: teacher.value.trim(),
    course: course.value.trim(),
    rating: Number(rating.value),
    message: feedbackMessage.value.trim(),
    updatedAt: serverTimestamp()
  };

  try {
    const editingId = feedbackId.value;

    if (editingId) {
      await updateDoc(doc(db, "feedback", editingId), data);
      feedbackStatus.textContent = "Feedback updated successfully!";
    } else {
      data.status = "pending";
      data.createdAt = serverTimestamp();
      data.adminNote = "";

      await addDoc(collection(db, "feedback"), data);
      feedbackStatus.textContent = "Feedback submitted successfully!";
    }

    resetFeedbackForm();
    await loadMyFeedback();
  } catch (error) {
    feedbackStatus.textContent = error.message;
  }
});

// 9. Reset feedback form
function resetFeedbackForm() {
  feedbackForm.reset();
  feedbackId.value = "";
  feedbackSubmit.textContent = "Submit Feedback";
  cancelEdit.hidden = true;
}

cancelEdit.addEventListener("click", resetFeedbackForm);

// 10. Load student's own feedback
async function loadMyFeedback() {
  myFeedbackList.innerHTML = "<p class='empty'>Loading...</p>";

  try {
    const q = query(
      collection(db, "feedback"),
      where("studentId", "==", currentUser.uid)
    );

    const snapshot = await getDocs(q);

    myFeedbackList.innerHTML = "";

    if (snapshot.empty) {
      myFeedbackList.innerHTML =
        "<p class='empty'>You have not submitted any feedback yet.</p>";
      return;
    }

    snapshot.forEach((item) => {
      const data = item.data();

      const card = document.createElement("div");
      card.className = "feedback-card";

      const heading = document.createElement("h3");
      heading.textContent = data.course || "Course";

      const details = document.createElement("p");
      details.textContent =
        `Teacher: ${data.teacher} | Rating: ${data.rating}/5`;

      const message = document.createElement("p");
      message.textContent = data.message;

      const status = document.createElement("span");
      status.className = `status ${data.status || "pending"}`;
      status.textContent = `Status: ${data.status || "pending"}`;

      card.append(heading, details, message, status);

      if ((data.status || "pending") === "pending") {
        const editBtn = document.createElement("button");
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => {
          feedbackId.value = item.id;
          teacher.value = data.teacher;
          course.value = data.course;
          rating.value = String(data.rating);
          feedbackMessage.value = data.message;

          feedbackSubmit.textContent = "Update Feedback";
          cancelEdit.hidden = false;

          window.scrollTo({ top: 0, behavior: "smooth" });
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.textContent = "Delete";
        deleteBtn.className = "secondary";
        deleteBtn.addEventListener("click", async () => {
          if (confirm("Are you sure you want to delete this feedback?")) {
            await deleteDoc(doc(db, "feedback", item.id));
            await loadMyFeedback();
          }
        });

        card.append(editBtn, deleteBtn);
      }

      myFeedbackList.appendChild(card);
    });
  } catch (error) {
    myFeedbackList.textContent = error.message;
  }
}

// 11. Admin: load all feedback
async function loadAllFeedback() {
  adminFeedbackList.innerHTML = "<p class='empty'>Loading...</p>";

  try {
    const snapshot = await getDocs(collection(db, "feedback"));

    adminFeedbackList.innerHTML = "";

    if (snapshot.empty) {
      adminFeedbackList.innerHTML =
        "<p class='empty'>No feedback has been submitted yet.</p>";
      return;
    }

    snapshot.forEach((item) => {
      const data = item.data();

      const card = document.createElement("div");
      card.className = "feedback-card";

      const heading = document.createElement("h3");
      heading.textContent = `${data.course} - ${data.teacher}`;

      const student = document.createElement("p");
      student.textContent = `Student: ${data.studentEmail}`;

      const ratingText = document.createElement("p");
      ratingText.textContent = `Rating: ${data.rating}/5`;

      const message = document.createElement("p");
      message.textContent = data.message;

      const status = document.createElement("p");
      status.textContent = `Current status: ${data.status || "pending"}`;

      const note = document.createElement("textarea");
      note.rows = 2;
      note.placeholder = "Write an admin review note";
      note.value = data.adminNote || "";

      const statusSelect = document.createElement("select");

      ["pending", "approved", "rejected"].forEach((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        statusSelect.appendChild(option);
      });

      statusSelect.value = data.status || "pending";

      const saveBtn = document.createElement("button");
      saveBtn.textContent = "Save Review";

      saveBtn.addEventListener("click", async () => {
        try {
          await updateDoc(doc(db, "feedback", item.id), {
            status: statusSelect.value,
            adminNote: note.value.trim(),
            reviewedAt: serverTimestamp(),
            reviewedBy: currentUser.uid,
            updatedAt: serverTimestamp()
          });

          alert("Review saved successfully!");
          await loadAllFeedback();
        } catch (error) {
          alert(error.message);
        }
      });

      card.append(
        heading,
        student,
        ratingText,
        message,
        status,
        note,
        statusSelect,
        saveBtn
      );

      adminFeedbackList.appendChild(card);
    });
  } catch (error) {
    adminFeedbackList.textContent = error.message;
  }
}