package expo.modules.alertsounds

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File

class AlertChannel : Record {
  /** Starts with "voice_" and changes with the sound: Android never lets a channel's sound change. */
  @Field val id: String = ""
  @Field val name: String = ""
  @Field val file: String = ""
}

/**
 * Notification channels that play a recording made on this phone.
 *
 * Android plays a channel's sound from its own process, which can't open the
 * app's private files, so each recording is added to the phone's list of
 * notification sounds. The app may add and remove its own there without asking
 * for any permission (Android 10 and later).
 */
class AlertSoundsModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("AlertSounds")

    /** Makes exactly these channels exist and returns the ids that are ready. */
    AsyncFunction("setChannels") { channels: List<AlertChannel> ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) emptyList<String>() else sync(channels)
    }
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun sync(channels: List<AlertChannel>): List<String> {
    val manager = context.getSystemService(NotificationManager::class.java)
    val keep = channels.map { it.id }.toSet()
    manager.notificationChannels
      .filter { it.id.startsWith(PREFIX) && it.id !in keep }
      .forEach { manager.deleteNotificationChannel(it.id) }

    val sounds = ownSounds()
    sounds.filterKeys { it !in keep }.values.forEach { context.contentResolver.delete(it, null, null) }

    return channels.filter { it.id.startsWith(PREFIX) }.mapNotNull { c ->
      if (manager.getNotificationChannel(c.id) != null && c.id in sounds) return@mapNotNull c.id
      val uri = sounds[c.id] ?: addSound(c) ?: return@mapNotNull null
      val channel = NotificationChannel(c.id, c.name, NotificationManager.IMPORTANCE_HIGH).apply {
        setSound(
          uri,
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        )
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 400, 200, 400)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      manager.createNotificationChannel(channel)
      c.id
    }
  }

  /** The recordings this app added before, by channel id. */
  @RequiresApi(Build.VERSION_CODES.Q)
  private fun ownSounds(): Map<String, Uri> {
    val found = mutableMapOf<String, Uri>()
    context.contentResolver.query(
      COLLECTION,
      arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.TITLE),
      "${MediaStore.MediaColumns.RELATIVE_PATH} = ? AND ${MediaStore.MediaColumns.OWNER_PACKAGE_NAME} = ?",
      arrayOf(FOLDER, context.packageName),
      null
    )?.use {
      while (it.moveToNext()) found[it.getString(1) ?: ""] = ContentUris.withAppendedId(COLLECTION, it.getLong(0))
    }
    return found
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun addSound(c: AlertChannel): Uri? {
    val source = File(requireNotNull(Uri.parse(c.file).path))
    if (!source.exists()) return null
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, "${c.id}.wav")
      put(MediaStore.MediaColumns.TITLE, c.id)
      put(MediaStore.MediaColumns.MIME_TYPE, "audio/x-wav")
      put(MediaStore.MediaColumns.RELATIVE_PATH, FOLDER)
      put(MediaStore.Audio.AudioColumns.IS_NOTIFICATION, 1)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = resolver.insert(COLLECTION, values) ?: return null
    return try {
      requireNotNull(resolver.openOutputStream(uri)).use { out -> source.inputStream().use { it.copyTo(out) } }
      resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
      uri
    } catch (e: Exception) {
      resolver.delete(uri, null, null)
      null
    }
  }

  private companion object {
    const val PREFIX = "voice_"
    const val FOLDER = "Notifications/MuslimProMax/"
    val COLLECTION: Uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
  }
}
